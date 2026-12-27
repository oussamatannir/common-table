-- This week's plans, the kitchen's progress so far and what is left in stock.

-- Lina's week is planned by hand. Sunday dinner is left open.
insert into plan_entry (client_id, day, slot, meal_id)
select 5, app.week_start(app.today()) + v.d, v.slot::meal_time, m.meal_id
from (values
  (0, 'breakfast', 'apple-porridge'),    (0, 'lunch', 'chickpea-curry'),  (0, 'dinner', 'beef-peppers'),
  (1, 'breakfast', 'avocado-egg-toast'), (1, 'lunch', 'falafel-plate'),   (1, 'dinner', 'shrimp-rice'),
  (2, 'breakfast', 'banana-pancakes'),   (2, 'lunch', 'halloumi-salad'),  (2, 'dinner', 'herb-salmon'),
  (3, 'breakfast', 'apple-porridge'),    (3, 'lunch', 'fattoush'),        (3, 'dinner', 'beef-peppers'),
  (4, 'breakfast', 'avocado-egg-toast'), (4, 'lunch', 'chickpea-curry'),  (4, 'dinner', 'shrimp-rice'),
  (5, 'breakfast', 'yogurt-berries'),    (5, 'lunch', 'falafel-plate'),   (5, 'dinner', 'tuna-nicoise'),
  (6, 'breakfast', 'banana-pancakes'),   (6, 'lunch', 'lemon-chicken')
) as v (d, slot, slug)
join meal m using (slug);

-- Everyone else is filled by the same function the dietitian's button uses.
select count(*) from client c
cross join lateral app.fill_gaps(c.person_id, app.week_start(app.today()), app.week_start(app.today())) f
where c.person_id <> 5;

-- Two clients still have meals to plan, so there is something to do.
delete from plan_entry
where (client_id = 6 and day >= app.today() + 2 and slot = 'dinner')
   or (client_id = 9 and day >= app.today() + 3);

update plan_entry set note = v.note
from (values (5, 0, 'lunch', 'Dressing on the side, please'),
             (6, 0, 'lunch', 'No bread today'),
             (13, 0, 'lunch', 'Pack it to take away'),
             (5, 0, 'dinner', 'Extra lemon if there is any')) as v (client, d, slot, note)
where plan_entry.client_id = v.client and plan_entry.day = app.today() + v.d
  and plan_entry.slot = v.slot::meal_time;

-- Cooking takes from stock, so lend the kitchen plenty while the past is replayed.
update ingredient set stock = 1000000;

-- Monday, Tuesday and today's breakfast are done. Lunch is in progress.
update plan_entry set status = 'cooking'
where day < app.today()
   or (day = app.today() and slot = 'breakfast')
   or (day = app.today() and slot = 'lunch' and client_id % 3 <> 0);
update plan_entry set status = 'ready'
where status = 'cooking' and not (day = app.today() and slot = 'lunch' and client_id % 3 = 2);
update plan_entry set status = 'served'
where status = 'ready' and not (day = app.today() and slot = 'lunch');

-- Stock: enough for the week and a margin, except for a few things that run short.
update ingredient i
set stock = ceil((coalesce(d.reserved, 0) * 1.15 + i.reorder_at * 1.2) / 100) * 100
from ingredient x
left join ingredient_demand d using (ingredient_id)
where x.ingredient_id = i.ingredient_id;

update ingredient i
set stock = ceil(d.reserved * v.share / 10) * 10
from (values ('Chicken breast', 0.6), ('Blueberries', 0.5), ('Avocado', 0.7)) as v (name, share),
     ingredient_demand d
where i.name = v.name and d.ingredient_id = i.ingredient_id;

-- Not even one portion of salmon: today's salmon cannot start until a delivery arrives.
update ingredient set stock = 90 where name = 'Salmon fillet';
