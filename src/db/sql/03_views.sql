-- Views. Nothing here is stored: change a recipe and every number follows.

-- What planned (not yet cooked) meals of the next seven days will use.
create view ingredient_demand as
select mi.ingredient_id, sum(mi.quantity) as reserved
from plan_entry p
join meal_ingredient mi using (meal_id)
where p.status = 'planned'
  and p.day between app.today() and app.today() + 6
group by mi.ingredient_id;
comment on view ingredient_demand is 'Grams reserved by plans that have not been cooked yet.';

create view meal_facts as
select m.meal_id, m.slug, m.name, m.description, m.created_by, m.active,
       array(select s.slot::text from meal_slot s where s.meal_id = m.meal_id order by s.slot) as slots,
       coalesce(round(sum(mi.quantity * i.kcal_per_100    / 100)), 0)::integer as kcal,
       coalesce(round(sum(mi.quantity * i.protein_per_100 / 100), 1), 0) as protein_g,
       coalesce(round(sum(mi.quantity * i.carbs_per_100   / 100), 1), 0) as carbs_g,
       coalesce(round(sum(mi.quantity * i.fat_per_100     / 100), 1), 0) as fat_g,
       coalesce(round(sum(mi.quantity * i.price_per_100   / 100), 2), 0) as cost,
       array(select distinct a.name
             from meal_ingredient x
             join ingredient_allergen ia using (ingredient_id)
             join allergen a using (allergen_id)
             where x.meal_id = m.meal_id
             order by a.name) as allergens,
       -- the scarcest ingredient decides how many more portions can still be promised
       coalesce(floor(min(greatest(i.stock - coalesce(d.reserved, 0), 0) / mi.quantity)), 0)::integer as portions_left
from meal m
left join meal_ingredient mi using (meal_id)
left join ingredient i using (ingredient_id)
left join ingredient_demand d using (ingredient_id)
group by m.meal_id;
comment on view meal_facts is 'Calories, macros, cost, allergens and portions left, computed from the recipe.';

-- security_invoker: the view obeys the row level security of whoever reads it.
create view client_card with (security_invoker = true) as
select c.person_id as client_id, p.full_name as name,
       extract(year from age(app.today(), c.birth_date))::integer as age,
       c.height_cm, c.target_kcal,
       array(select a.name from client_allergy ca join allergen a using (allergen_id)
             where ca.client_id = c.person_id order by a.name) as allergies,
       c.dietitian_id, d.full_name as dietitian_name, c.ends_on
from client c
join person p on p.person_id = c.person_id
join person d on d.person_id = c.dietitian_id;
comment on view client_card is 'One line about a client.';

create view plan_detail with (security_invoker = true) as
select p.entry_id, p.client_id, p.day, p.slot, p.status, p.note, p.meal_id,
       f.slug, f.name as meal_name, f.kcal
from plan_entry p
join meal_facts f using (meal_id);
comment on view plan_detail is 'Plan entries with the meal name and calories.';

create view visit_detail with (security_invoker = true) as
select v.visit_id, v.client_id, p.full_name as client_name, v.dietitian_id,
       to_char(v.starts_at, 'YYYY-MM-DD"T"HH24:MI') as starts_at, v.minutes, v.status, v.note
from visit v
join person p on p.person_id = v.client_id;
comment on view visit_detail is 'Visits with the client name.';

-- Only dietitians may read this one, so only they can open the client list.
create view client_overview with (security_invoker = true) as
select c.*,
       (select count(*) from plan_entry e
         where e.client_id = c.client_id and e.status <> 'skipped'
           and e.day between app.week_start(app.today()) and app.week_start(app.today()) + 6)::integer as filled,
       21 as slots,
       last.kg as latest_kg,
       last.kg - first.kg as change_kg,
       (select to_char(min(v.starts_at), 'YYYY-MM-DD"T"HH24:MI') from visit v
         where v.client_id = c.client_id and v.status <> 'declined' and v.starts_at >= app.today()) as next_visit
from client_card c
left join lateral (select w.kg from weight_log w where w.client_id = c.client_id order by w.day desc limit 1) last on true
left join lateral (select w.kg from weight_log w where w.client_id = c.client_id order by w.day limit 1) first on true;
comment on view client_overview is 'The dietitian list: this week, weight trend and next visit.';

-- Why a client needs a look, one row per reason.
create view client_attention with (security_invoker = true) as
with week as (
  select app.today() as today, app.week_start(app.today()) + 6 as sunday
)
-- empty meals between today and Sunday
select c.client_id, c.name as client_name, 'gaps' as kind,
       format('%s still empty this week',
              case (w.sunday - w.today + 1) * 3 - count(e.entry_id) when 1 then '1 meal'
              else (w.sunday - w.today + 1) * 3 - count(e.entry_id) || ' meals' end) as detail
from client_card c
cross join week w
left join plan_entry e on e.client_id = c.client_id and e.day between w.today and w.sunday
group by c.client_id, c.name, w.today, w.sunday
having (w.sunday - w.today + 1) * 3 - count(e.entry_id) > 0
union all
-- latest weigh-in compared with the one three weeks before it
select c.client_id, c.name, 'weight_up', format('Up %s kg in three weeks', t.kg - t.earlier)
from client_card c
join lateral (
  select w.kg, lead(w.kg, 3) over (order by w.day desc) as earlier
  from weight_log w where w.client_id = c.client_id
  order by w.day desc limit 1
) t on t.kg - t.earlier >= 0.8
union all
select c.client_id, c.name, 'ending',
       case c.ends_on - app.today() when 0 then 'Membership ends today' when 1 then 'Membership ends tomorrow'
       else format('Membership ends in %s days', c.ends_on - app.today()) end
from client_card c
where c.ends_on - app.today() between 0 and 14
union all
select c.client_id, c.name, 'no_visit', 'No visit booked and none in the last 30 days'
from client_card c
where not exists (select 1 from visit v
                  where v.client_id = c.client_id and v.status <> 'declined'
                    and v.starts_at >= app.today() - 30);
comment on view client_attention is 'Clients who need a look today, and why.';

create view recipe_book with (security_invoker = true) as
select f.*, f.created_by = app.uid() as mine,
       (select coalesce(jsonb_agg(jsonb_build_object('ingredientId', i.ingredient_id, 'name', i.name,
                                  'quantity', mi.quantity, 'unit', i.unit) order by mi.quantity desc, i.name), '[]')
        from meal_ingredient mi join ingredient i using (ingredient_id)
        where mi.meal_id = f.meal_id) as recipe
from meal_facts f
where f.active;
comment on view recipe_book is 'Meals with their recipes, for the composer.';

create view ingredient_card with (security_invoker = true) as
select i.ingredient_id, i.name, i.unit, i.kcal_per_100, i.protein_per_100, i.carbs_per_100, i.fat_per_100,
       i.price_per_100,
       array(select a.name from ingredient_allergen ia join allergen a using (allergen_id)
             where ia.ingredient_id = i.ingredient_id order by a.name) as allergens
from ingredient i;
comment on view ingredient_card is 'Ingredients with their allergens.';

create view stock_line as
select i.ingredient_id, i.name, i.unit, i.stock,
       coalesce(d.reserved, 0) as reserved,
       -- enough for the week plus the reorder level, rounded up to the next 100
       greatest(ceil((coalesce(d.reserved, 0) + i.reorder_at - i.stock) / 100) * 100, 0) as to_buy,
       i.reorder_at, i.price_per_100
from ingredient i
left join ingredient_demand d using (ingredient_id);
comment on view stock_line is 'Kitchen stock, what the week needs and what to buy.';

-- The kitchen gets no access to client tables. This view hands it exactly what a ticket needs:
-- a name, the allergies, the recipe and the note. No weights, messages or visits.
create view kitchen_ticket as
select p.entry_id, p.day, p.slot, p.status, pe.full_name as client_name,
       array(select a.name from client_allergy ca join allergen a using (allergen_id)
             where ca.client_id = p.client_id order by a.name) as allergies,
       p.meal_id, m.slug, m.name as meal_name, p.note,
       (select jsonb_agg(jsonb_build_object('name', i.name, 'quantity', mi.quantity, 'unit', i.unit)
                         order by mi.quantity desc, i.name)
        from meal_ingredient mi join ingredient i using (ingredient_id)
        where mi.meal_id = p.meal_id) as recipe,
       array(select i.name from meal_ingredient mi join ingredient i using (ingredient_id)
             where p.status = 'planned' and mi.meal_id = p.meal_id and i.stock < mi.quantity
             order by i.name) as short
from plan_entry p
join person pe on pe.person_id = p.client_id
join meal m using (meal_id);
comment on view kitchen_ticket is 'What the kitchen sees of a plan entry.';

-- The demo lets a visitor choose a seat, so names and roles are listed for everyone.
create view seat as
select person_id, full_name as name,
       case role when 'cook' then 'kitchen' else role::text end as role
from person;
comment on view seat is 'Who you can sit as in the demo.';
