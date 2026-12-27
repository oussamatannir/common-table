-- The "Questions" screen. Each block is one question and the query that answers it.

-- id: chicken-meals
-- question: Which meals contain chicken, and what is in a portion?
select f.name, f.kcal, f.protein_g, mi.quantity as chicken_g
from meal_facts f
join meal_ingredient mi using (meal_id)
join ingredient i using (ingredient_id)
where i.name ilike '%chicken%'
order by f.protein_g desc;

-- id: active-clients
-- question: Who is an active member, and for how much longer?
select p.full_name as client, d.full_name as dietitian, c.ends_on,
       c.ends_on - app.today() as days_left
from client c
join person p on p.person_id = c.person_id
join person d on d.person_id = c.dietitian_id
where app.today() between c.starts_on and c.ends_on
order by days_left;

-- id: busiest-dietitian
-- question: Which dietitian is the busiest?
select p.full_name as dietitian,
       count(distinct c.person_id) as clients,
       count(v.visit_id) filter (where v.status = 'accepted' and v.starts_at >= app.today()) as visits_ahead,
       rank() over (order by count(distinct c.person_id) desc) as place
from dietitian d
join person p using (person_id)
left join client c on c.dietitian_id = d.person_id
left join visit v on v.dietitian_id = d.person_id and v.client_id = c.person_id
group by p.full_name
order by place;

-- id: food-cost
-- question: What does each client's food cost this week, served and still to come?
select p.full_name as client,
       coalesce(sum(f.cost) filter (where e.status = 'served'), 0) as served_cost,
       coalesce(sum(f.cost) filter (where e.status in ('planned', 'cooking', 'ready')), 0) as still_to_cook,
       sum(f.cost) filter (where e.status <> 'skipped') as week_total
from plan_entry e
join meal_facts f using (meal_id)
join person p on p.person_id = e.client_id
where e.day between app.week_start(app.today()) and app.week_start(app.today()) + 6
group by p.full_name
order by week_total desc;

-- id: expiring
-- question: Which memberships end in the next 30 days?
select p.full_name as client, c.ends_on, c.ends_on - app.today() as days_left
from client c
join person p using (person_id)
where c.ends_on between app.today() and app.today() + 30
order by c.ends_on;

-- id: bmi
-- question: What is each client's body mass index now?
select p.full_name as client, w.kg, c.height_cm, b.bmi,
       case when b.bmi < 18.5 then 'under'
            when b.bmi < 25   then 'healthy range'
            when b.bmi < 30   then 'over'
            else 'well over' end as band
from client c
join person p using (person_id)
cross join lateral (select kg from weight_log where client_id = c.person_id order by day desc limit 1) w
cross join lateral (select round(w.kg / (c.height_cm / 100.0) ^ 2, 1) as bmi) b
order by b.bmi;

-- id: visits-per-client
-- question: How many visits has each client had or asked for?
select p.full_name as client,
       count(v.visit_id) filter (where v.status = 'accepted' and v.starts_at < app.today()) as past,
       count(v.visit_id) filter (where v.status = 'accepted' and v.starts_at >= app.today()) as booked,
       count(v.visit_id) filter (where v.status = 'requested') as waiting_for_answer
from client c
join person p using (person_id)
left join visit v on v.client_id = c.person_id
group by p.full_name
order by past desc, p.full_name;

-- id: weight-trend
-- question: Who is losing weight fastest, and who is gaining?
with steps as (
  select client_id, day, kg,
         kg - lag(kg) over (partition by client_id order by day) as since_last,
         first_value(kg) over (partition by client_id order by day) as start_kg,
         row_number() over (partition by client_id order by day desc) as newest
  from weight_log
)
select p.full_name as client, s.start_kg, s.kg as now_kg,
       s.kg - s.start_kg as change_kg, s.since_last as last_week_kg
from steps s
join person p on p.person_id = s.client_id
where s.newest = 1
order by change_kg;

-- id: safe-choice
-- question: How many meals can each allergic client safely choose from?
select p.full_name as client,
       string_agg(distinct a.name, ', ') as allergic_to,
       safe.meals as safe_meals,
       (select count(*) from meal where active) as all_meals
from client_allergy ca
join allergen a using (allergen_id)
join person p on p.person_id = ca.client_id
cross join lateral (
  select count(*) as meals
  from meal_facts f
  where f.active
    and not exists (select 1 from client_allergy x join allergen y using (allergen_id)
                    where x.client_id = ca.client_id and y.name = any (f.allergens))
) safe
group by p.full_name, safe.meals
order by safe.meals;

-- id: running-short
-- question: Which ingredients will run out before the week's plans are cooked?
with need as (
  select mi.ingredient_id, sum(mi.quantity) as grams, count(*) as tickets
  from plan_entry e
  join meal_ingredient mi using (meal_id)
  where e.status = 'planned' and e.day between app.today() and app.today() + 6
  group by mi.ingredient_id
)
select i.name, i.unit, i.stock as in_stock, n.grams as needed, n.grams - i.stock as short_by, n.tickets
from need n
join ingredient i using (ingredient_id)
where n.grams > i.stock
order by short_by desc;

-- id: favourite-meals
-- question: What is the most planned meal at each time of day?
select slot, name as meal, times
from (
  select e.slot, m.name, count(*) as times,
         dense_rank() over (partition by e.slot order by count(*) desc) as place
  from plan_entry e
  join meal m using (meal_id)
  where e.status <> 'skipped'
  group by e.slot, m.name
) ranked
where place = 1
order by slot, meal;

-- id: day-against-target
-- question: How close does each client's planned day come to their target?
with per_day as (
  select e.client_id, e.day, sum(f.kcal) as kcal
  from plan_entry e
  join meal_facts f using (meal_id)
  where e.status <> 'skipped'
    and e.day between app.week_start(app.today()) and app.week_start(app.today()) + 6
  group by e.client_id, e.day
  having count(*) = 3
)
select p.full_name as client, c.target_kcal,
       round(avg(d.kcal)) as average_day_kcal,
       round(avg(d.kcal)) - c.target_kcal as difference,
       count(*) as full_days
from per_day d
join client c on c.person_id = d.client_id
join person p on p.person_id = d.client_id
group by p.full_name, c.target_kcal
order by difference;

-- id: conversations
-- question: How many messages has each client exchanged with their dietitian?
select p.full_name as client, d.full_name as dietitian,
       count(m.message_id) as messages, max(m.sent_at) as latest
from client c
join person p on p.person_id = c.person_id
join person d on d.person_id = c.dietitian_id
left join message m on c.person_id in (m.sender_id, m.recipient_id)
group by p.full_name, d.full_name
order by messages desc, client;

-- id: popular-week
-- question: Which meals is the kitchen planning to cook most this week?
select m.name as meal, count(*) as times_planned
from plan_entry e
join meal m using (meal_id)
where e.status <> 'skipped'
  and e.day between app.week_start(app.today()) and app.week_start(app.today()) + 6
group by m.name
order by times_planned desc, meal
limit 12;
