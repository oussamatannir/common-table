-- Who may see and change what. Every screen runs its SQL as one of these roles.
-- Note for readers: the database runs in your own browser, so you own it. This shows
-- how PostgreSQL separates roles; it is not protecting a secret from you.

create role app_dietitian nologin;
create role app_client    nologin;
create role app_kitchen   nologin;
create role app_reader    nologin;  -- the question box: may look, may never write

-- Identity (app.user_id) is set first, then the role is taken. This is not a lock: SQL run as
-- one of these roles could still `set local app.user_id` or `reset role`. The screens only send
-- their own fixed statements. The question box is the one place that runs typed SQL, and there
-- neither can be written: the text has to be a query, and set_config is revoked.
revoke execute on function pg_catalog.set_config(text, text, boolean) from public;
revoke update on pg_catalog.pg_settings from public;

revoke execute on all functions in schema app from public;
grant usage on schema app to app_dietitian, app_client, app_kitchen, app_reader;
grant execute on function app.uid(), app.today(), app.now(), app.week_start(date)
  to app_dietitian, app_client, app_kitchen, app_reader;
grant execute on function app.is_my_client(integer), app.my_dietitian(), app.may_message(integer)
  to app_dietitian, app_client, app_kitchen;
grant execute on function app.close_day() to app_dietitian, app_client, app_kitchen;
grant execute on function app.fill_gaps(integer, date, date) to app_dietitian;
grant execute on function app.free_times(date) to app_client;

-- The menu and the calendar are no secret.
grant select on clock, seat, allergen, meal, meal_slot, meal_ingredient, ingredient, ingredient_allergen,
                meal_facts, ingredient_demand
  to app_dietitian, app_client, app_kitchen;

-- Dietitian: their own clients and everything about them.
grant select on person, dietitian, cook, client, client_allergy, plan_entry, visit, weight_log, message,
                client_card, plan_detail, visit_detail, client_overview, client_attention,
                recipe_book, ingredient_card
  to app_dietitian;
-- Who did something, and when, is filled in by the database. The insert grants below leave
-- those columns out, so no role can name another person or another time.
alter table message        alter column sender_id set default app.uid(), alter column sent_at set default app.now();
alter table stock_delivery alter column received_by set default app.uid(), alter column received_on set default app.today();
alter table meal           alter column created_by set default app.uid();

grant insert (client_id, day, slot, meal_id), delete on plan_entry to app_dietitian;
grant update (meal_id, note, status) on plan_entry to app_dietitian;
grant update (status) on visit to app_dietitian;
grant insert (recipient_id, body) on message to app_dietitian;
grant insert (slug, name, description), update (name, description, active), delete on meal to app_dietitian;
grant insert, update, delete on meal_slot, meal_ingredient to app_dietitian;

-- Client: their own rows.
grant select on person, client, client_allergy, plan_entry, visit, weight_log, message,
                client_card, plan_detail, visit_detail
  to app_client;
grant update (meal_id, note, status) on plan_entry to app_client;
grant insert (client_id, dietitian_id, starts_at, note) on visit to app_client;
grant insert (recipient_id, body) on message to app_client;
grant insert on weight_log to app_client; -- the policy below holds it to their own row, today
grant update (kg) on weight_log to app_client;

-- Kitchen: tickets and stock. Nothing about weights, messages or visits.
grant select on kitchen_ticket, stock_line, plan_entry to app_kitchen;
grant update (status) on plan_entry to app_kitchen;
grant update (stock) on ingredient to app_kitchen;
grant select, insert (ingredient_id, quantity) on stock_delivery to app_kitchen;

-- The question box reads everything except what people wrote to each other.
grant select on clock, person, dietitian, cook, client, allergen, client_allergy, ingredient, ingredient_allergen,
                meal, meal_slot, meal_ingredient, plan_entry, visit, weight_log, stock_delivery,
                meal_facts, ingredient_demand, client_card, plan_detail, visit_detail, seat
  to app_reader;
grant select (message_id, sender_id, recipient_id, sent_at) on message to app_reader;

-- Row level security: the same query returns different rows to different people.
alter table person          enable row level security;
alter table client          enable row level security;
alter table client_allergy  enable row level security;
alter table plan_entry      enable row level security;
alter table visit           enable row level security;
alter table weight_log      enable row level security;
alter table message         enable row level security;
alter table meal            enable row level security;
alter table meal_slot       enable row level security;
alter table meal_ingredient enable row level security;

create policy question_box on person          for select to app_reader using (true);
create policy question_box on client          for select to app_reader using (true);
create policy question_box on client_allergy  for select to app_reader using (true);
create policy question_box on plan_entry      for select to app_reader using (true);
create policy question_box on visit           for select to app_reader using (true);
create policy question_box on weight_log      for select to app_reader using (true);
create policy question_box on message         for select to app_reader using (true);
create policy question_box on meal            for select to app_reader using (true);
create policy question_box on meal_slot       for select to app_reader using (true);
create policy question_box on meal_ingredient for select to app_reader using (true);

create policy dietitian_sees on person for select to app_dietitian
  using (person_id = app.uid() or role <> 'client' or app.is_my_client(person_id));
create policy client_sees on person for select to app_client
  using (person_id = app.uid() or person_id = app.my_dietitian());

create policy own_clients on client         for select to app_dietitian using (dietitian_id = app.uid());
create policy own_row     on client         for select to app_client    using (person_id = app.uid());
create policy own_clients on client_allergy for select to app_dietitian using (app.is_my_client(client_id));
create policy own_row     on client_allergy for select to app_client    using (client_id = app.uid());

create policy dietitian_reads on plan_entry for select to app_dietitian using (app.is_my_client(client_id));
create policy dietitian_adds on plan_entry for insert to app_dietitian
  with check (app.is_my_client(client_id) and status = 'planned' and day >= app.today());
create policy dietitian_changes on plan_entry for update to app_dietitian
  using (app.is_my_client(client_id) and status in ('planned', 'skipped') and day >= app.today())
  with check (app.is_my_client(client_id) and status = 'planned');
create policy dietitian_removes on plan_entry for delete to app_dietitian
  using (app.is_my_client(client_id) and status in ('planned', 'skipped') and day >= app.today());

create policy client_reads on plan_entry for select to app_client using (client_id = app.uid());
-- a client may also take back a skip, for as long as that day is open
create policy client_changes on plan_entry for update to app_client
  using (client_id = app.uid() and status in ('planned', 'skipped') and day >= app.today())
  with check (client_id = app.uid() and status in ('planned', 'skipped'));

create policy kitchen_reads on plan_entry for select to app_kitchen using (true);
create policy kitchen_cooks on plan_entry for update to app_kitchen
  using (day = app.today() and status <> 'skipped')
  with check (status in ('cooking', 'ready', 'served'));

create policy own_diary on visit for select to app_dietitian using (dietitian_id = app.uid());
create policy own_answer on visit for update to app_dietitian
  using (dietitian_id = app.uid() and status = 'requested')
  with check (dietitian_id = app.uid() and status in ('accepted', 'declined'));
create policy own_visits on visit for select to app_client using (client_id = app.uid());
create policy ask_for_visit on visit for insert to app_client
  with check (client_id = app.uid() and dietitian_id = app.my_dietitian() and status = 'requested');

create policy dietitian_reads on weight_log for select to app_dietitian using (app.is_my_client(client_id));
create policy client_reads on weight_log for select to app_client using (client_id = app.uid());
create policy client_logs on weight_log for insert to app_client
  with check (client_id = app.uid() and day = app.today());
create policy client_corrects on weight_log for update to app_client
  using (client_id = app.uid() and day = app.today()) with check (client_id = app.uid());

create policy mine_only on message for select to app_dietitian, app_client
  using (app.uid() in (sender_id, recipient_id));
create policy write_to_my_people on message for insert to app_dietitian, app_client
  with check (sender_id = app.uid() and app.may_message(recipient_id));

create policy everyone_reads on meal            for select to app_dietitian, app_client, app_kitchen using (true);
create policy everyone_reads on meal_slot       for select to app_dietitian, app_client, app_kitchen using (true);
create policy everyone_reads on meal_ingredient for select to app_dietitian, app_client, app_kitchen using (true);
create policy author_adds    on meal for insert to app_dietitian with check (created_by = app.uid());
create policy author_changes on meal for update to app_dietitian using (created_by = app.uid());
create policy author_removes on meal for delete to app_dietitian using (created_by = app.uid());
create policy author_writes on meal_slot to app_dietitian
  using (exists (select 1 from meal m where m.meal_id = meal_slot.meal_id and m.created_by = app.uid()));
create policy author_writes on meal_ingredient to app_dietitian
  using (exists (select 1 from meal m where m.meal_id = meal_ingredient.meal_id and m.created_by = app.uid()));
