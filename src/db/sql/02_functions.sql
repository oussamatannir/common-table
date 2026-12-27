-- Small helpers used by views, rules and row level security.

-- Who is asking. Set per transaction by the app, together with the database role.
create function app.uid() returns integer language sql stable
  return nullif(current_setting('app.user_id', true), '')::integer;

create function app.today() returns date language sql stable
  return (select today from public.clock);

-- Demo date plus the wall clock time.
create function app.now() returns timestamp language sql stable
  return app.today() + localtime(0);

create function app.week_start(d date) returns date language sql immutable
  return d - (extract(isodow from d)::integer - 1);

-- "security definer" lets a policy look up ownership without needing its own rights on the table.
create function app.is_my_client(who integer) returns boolean
language sql stable security definer set search_path = public, pg_temp as
$$ select exists (select 1 from client where person_id = who and dietitian_id = app.uid()) $$;

create function app.my_dietitian() returns integer
language sql stable security definer set search_path = public, pg_temp as
$$ select dietitian_id from client where person_id = app.uid() $$;

-- A client writes to their own dietitian, a dietitian to their own clients. Nobody else.
create function app.may_message(other integer) returns boolean
language sql stable security definer set search_path = public, pg_temp as
$$ select coalesce(other = app.my_dietitian(), false) or app.is_my_client(other) $$;
