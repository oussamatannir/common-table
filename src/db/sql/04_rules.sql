-- Rules the database enforces no matter which screen, or which mistake, sends the statement.
--   CT001  the meal contains an allergen of this client
--   CT002  not enough stock to start cooking
--   CT003  that change is not allowed from here

-- CT001: checked whenever a meal is put on a plan or goes to the stove.
-- security definer, so that row level security can never hide an allergy from the check.
create function app.refuse_allergen() returns trigger
language plpgsql security definer set search_path = public, pg_temp as
$$
declare
  clash record;
begin
  if tg_op = 'UPDATE' and new.meal_id = old.meal_id and new.client_id = old.client_id
     and (new.status = old.status or new.status not in ('planned', 'cooking')) then
    return new;
  end if;

  -- not their client: row level security refuses the row anyway, so say nothing about the allergy
  if current_setting('role') = 'app_dietitian' and not app.is_my_client(new.client_id) then
    return new;
  end if;

  select m.name as meal, i.name as ingredient, a.name as allergen, p.full_name as client
    into clash
  from meal_ingredient mi
  join ingredient i          using (ingredient_id)
  join ingredient_allergen ia using (ingredient_id)
  join client_allergy ca     on ca.allergen_id = ia.allergen_id and ca.client_id = new.client_id
  join allergen a            on a.allergen_id = ia.allergen_id
  join meal m                on m.meal_id = mi.meal_id
  join person p              on p.person_id = ca.client_id
  where mi.meal_id = new.meal_id
  limit 1;

  if found then
    raise exception '% contains %. % is allergic to %.',
      clash.meal, lower(clash.ingredient), clash.client, clash.allergen
      using errcode = 'CT001', hint = 'Pick a meal without that allergen.';
  end if;
  return new;
end
$$;

create trigger allergen_rule before insert or update on plan_entry
  for each row execute function app.refuse_allergen();

-- The same promise from the other side: a new allergy or a changed recipe may not
-- leave an unsafe meal waiting on someone's plan.
create function app.refuse_unsafe_plans() returns trigger
language plpgsql security definer set search_path = public, pg_temp as
$$
declare
  clash record;
begin
  select p.full_name as client, m.name as meal, a.name as allergen, e.day, app.is_my_client(e.client_id) as mine
    into clash
  from plan_entry e
  join meal_ingredient mi     using (meal_id)
  join ingredient_allergen ia using (ingredient_id)
  join client_allergy ca      on ca.client_id = e.client_id and ca.allergen_id = ia.allergen_id
  join allergen a             on a.allergen_id = ia.allergen_id
  join meal m                 on m.meal_id = e.meal_id
  join person p               on p.person_id = e.client_id
  where e.status in ('planned', 'cooking', 'ready')
    and e.day >= app.today()
  order by app.is_my_client(e.client_id) desc, e.day -- the caller's own clients are named first
  limit 1;

  if found then
    -- a dietitian is told nothing about another dietitian's client
    if current_setting('role') = 'app_dietitian' and not clash.mine then
      raise exception 'This would make a planned meal unsafe for a client of another dietitian.'
        using errcode = 'CT001', hint = 'Ask that dietitian to replace the meal, or leave the recipe as it is.';
    end if;
    raise exception 'This would make a planned meal unsafe. % has % on % and is allergic to %.',
      clash.client, clash.meal, to_char(clash.day, 'FMDay DD Mon'), clash.allergen
      using errcode = 'CT001', hint = 'Replace that meal on the plan first, then try again.';
  end if;
  return null;
end
$$;

create trigger recheck_plans after insert or update on client_allergy
  for each statement execute function app.refuse_unsafe_plans();
create trigger recheck_plans after insert or update on meal_ingredient
  for each statement execute function app.refuse_unsafe_plans();
create trigger recheck_plans after insert or update on ingredient_allergen
  for each statement execute function app.refuse_unsafe_plans();

-- CT003: a ticket moves one way. Rows loaded without a signed-in person (the seed) may
-- be inserted in the past, but even they cannot jump a step later.
create function app.ticket_moves_forward() returns trigger
language plpgsql security definer set search_path = public, pg_temp as
$$
begin
  if tg_op = 'INSERT' then
    if app.uid() is not null and (new.day < app.today() or new.status <> 'planned') then
      raise exception 'A new plan entry starts as planned, from today onward' using errcode = 'CT003';
    end if;
    return new;
  end if;

  if (new.client_id, new.day, new.slot) is distinct from (old.client_id, old.day, old.slot) then
    raise exception 'A plan entry cannot be moved; remove it and plan again' using errcode = 'CT003';
  end if;
  if app.uid() is not null and old.day < app.today() then
    raise exception 'That day is already closed' using errcode = 'CT003';
  end if;

  if new.status <> old.status and (old.status::text, new.status::text) not in (
       ('planned', 'cooking'), ('cooking', 'ready'), ('ready', 'served'),
       ('planned', 'skipped'), ('skipped', 'planned')) then
    raise exception 'A ticket cannot go from % to %', old.status, new.status
      using errcode = 'CT003', hint = 'The order is planned, cooking, ready, served.';
  end if;
  if new.meal_id <> old.meal_id and not (old.status in ('planned', 'skipped') and new.status = 'planned') then
    raise exception 'The meal can only change while it has not been cooked' using errcode = 'CT003';
  end if;
  if new.note is distinct from old.note and old.status not in ('planned', 'skipped') then
    raise exception 'The note can only change before cooking starts' using errcode = 'CT003';
  end if;
  return new;
end
$$;

create trigger status_rule before insert or update on plan_entry
  for each row execute function app.ticket_moves_forward();

-- CT002: starting to cook takes the whole recipe out of stock, or nothing at all.
create function app.take_from_stock() returns trigger
language plpgsql security definer set search_path = public, pg_temp as
$$
declare
  missing text;
begin
  select string_agg(format('%s (needs %s %s, has %s %s)', i.name, mi.quantity::float8, i.unit, i.stock::float8, i.unit), ', ' order by i.name)
    into missing
  from meal_ingredient mi
  join ingredient i using (ingredient_id)
  where mi.meal_id = new.meal_id and i.stock < mi.quantity;

  if missing is not null then
    raise exception 'Not enough in stock: %', missing
      using errcode = 'CT002', hint = 'Receive a delivery, then start again.';
  end if;

  update ingredient i set stock = i.stock - mi.quantity
  from meal_ingredient mi
  where mi.meal_id = new.meal_id and i.ingredient_id = mi.ingredient_id;

  new.cooked_by := (select person_id from cook where person_id = app.uid());
  return new;
end
$$;

create trigger stock_rule before update on plan_entry
  for each row when (old.status = 'planned' and new.status = 'cooking')
  execute function app.take_from_stock();

-- Visits are booked from today onward. (Office hours and overlaps are constraints on the table.)
create function app.refuse_past_visit() returns trigger language plpgsql as
$$
begin
  if app.uid() is not null and new.starts_at::date < app.today() then
    raise exception 'Pick a day from today onward' using errcode = 'CT003';
  end if;
  return new;
end
$$;

create trigger not_in_the_past before insert on visit
  for each row execute function app.refuse_past_visit();

-- Closing the day: cooked food is served, untouched meals are skipped, the clock moves on,
-- and a visit request nobody answered in time is declined.
create function app.close_day() returns date
language plpgsql security definer set search_path = public, pg_temp as
$$
begin
  update plan_entry set status = 'skipped' where day = app.today() and status = 'planned';
  update plan_entry set status = 'ready'   where day = app.today() and status = 'cooking';
  update plan_entry set status = 'served'  where day = app.today() and status = 'ready';
  update clock set today = today + 1;
  update visit set status = 'declined' where status = 'requested' and starts_at < app.today();
  return app.today();
end
$$;

-- Free half hours of the client's own dietitian, without showing who took the others.
create function app.free_times(on_day date) returns setof text
language sql stable security definer set search_path = public, pg_temp as
$$
  select to_char(t, 'HH24:MI')
  from generate_series(on_day + time '09:00', on_day + time '16:30', interval '30 minutes') as t
  where on_day >= app.today()
    and extract(isodow from on_day) < 6
    and not exists (select 1 from visit v
                    where v.dietitian_id = app.my_dietitian()
                      and v.status <> 'declined'
                      and v.during && tsrange(t, t + interval '30 minutes'))
  order by t
$$;

-- "Fill the gaps": put a safe meal in every empty slot of a week.
-- For each gap it looks at meals that suit the slot, contain none of the client's
-- allergens and were not used two days either side, then takes one that brings the
-- day closest to the target. Runs with the caller's own rights.
create function app.fill_gaps(who integer, week_of date, from_day date default app.today())
returns setof plan_entry language plpgsql set search_path = public, pg_temp as
$$
declare
  gap    record;
  chosen integer;
begin
  for gap in
    select d::date as day, s as slot
    from generate_series(greatest(week_of, from_day), week_of + 6, interval '1 day') as d
    cross join unnest(enum_range(null::meal_time)) as s
    where not exists (select 1 from plan_entry e
                      where e.client_id = who and e.day = d::date and e.slot = s)
    order by 1, 2
  loop
    -- calories straight from the recipes: meal_facts also works out stock, which is not needed here
    with energy as (
      select m.meal_id, m.slug, m.active,
             coalesce(round(sum(mi.quantity * i.kcal_per_100 / 100)), 0)::integer as kcal
      from meal m
      left join meal_ingredient mi using (meal_id)
      left join ingredient i using (ingredient_id)
      group by m.meal_id
    ),
    today_so_far as (
      select coalesce(sum(f.kcal), 0) as kcal, 3 - count(*) as open_slots
      from plan_entry e join energy f using (meal_id)
      where e.client_id = who and e.day = gap.day and e.status <> 'skipped'
    ),
    share as (
      -- what this meal should weigh so the whole day lands a little under the target
      select (c.target_kcal - 40 - t.kcal) / greatest(t.open_slots, 1)::numeric as kcal
      from client c, today_so_far t
      where c.person_id = who
    )
    select f.meal_id into chosen
    from energy f, share
    where f.active
      and exists (select 1 from meal_slot s where s.meal_id = f.meal_id and s.slot = gap.slot)
      and not exists (select 1 from client_allergy ca
                      join ingredient_allergen ia using (allergen_id)
                      join meal_ingredient mi using (ingredient_id)
                      where ca.client_id = who and mi.meal_id = f.meal_id)
      and not exists (select 1 from plan_entry e
                      where e.client_id = who and e.meal_id = f.meal_id
                        and e.day between gap.day - 2 and gap.day + 2)
    order by floor(abs(f.kcal - share.kcal) / 90),                     -- near enough is equal,
             hashtext(format('%s %s %s', who, gap.day, f.slug))        -- and then variety wins
    limit 1;

    if chosen is not null then
      return query
        insert into plan_entry (client_id, day, slot, meal_id)
        values (who, gap.day, gap.slot, chosen)
        returning *;
    end if;
  end loop;
end
$$;

-- Tell the open screens which table changed. Delivered only if the transaction commits.
create function app.changed() returns trigger language plpgsql as
$$ begin perform pg_notify('changed', tg_table_name); return null; end $$;

do $$
declare t text;
begin
  foreach t in array array['clock','plan_entry','visit','weight_log','message','ingredient',
                           'meal','meal_slot','meal_ingredient','client_allergy','stock_delivery']
  loop
    execute format('create trigger changed after insert or update or delete on %I
                    for each statement execute function app.changed()', t);
  end loop;
end $$;
