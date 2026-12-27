-- Fictional people. No passwords, emails or phone numbers exist anywhere in this database.

-- The calendar starts on the Wednesday of the real current week, so the demo always
-- has two days behind it and a few ahead. The app passes in the visitor's date.
insert into clock (today)
select date_trunc('week', coalesce(nullif(current_setting('app.seed_date', true), '')::date, current_date))::date + 2;

insert into person (person_id, full_name, role) values
  (1, 'Maya Haddad',  'dietitian'),
  (2, 'Karim Daher',  'dietitian'),
  (3, 'Rami Saliba',  'cook'),
  (4, 'Hana Aoun',    'cook'),
  (5, 'Lina Farah',   'client'),
  (6, 'Nour Khoury',  'client'),
  (7, 'Jad Saab',     'client'),
  (8, 'Rana Sleiman', 'client'),
  (9, 'Karl Azar',    'client'),
  (10, 'Sara Najjar', 'client'),
  (11, 'Omar Fares',  'client'),
  (12, 'Tala Harb',   'client'),
  (13, 'Ziad Mansour','client'),
  (14, 'Yara Daou',   'client'),
  (15, 'Hadi Chahine','client'),
  (16, 'Lea Nassar',  'client');
alter table person alter column person_id restart with 17;

insert into dietitian (person_id, qualification) values
  (1, 'MSc Clinical Nutrition'),
  (2, 'BSc Nutrition and Dietetics');

insert into cook (person_id, station) values
  (3, 'Hot kitchen'),
  (4, 'Cold kitchen');

insert into client (person_id, dietitian_id, birth_date, height_cm, target_kcal, starts_on, ends_on)
select v.id, v.dietitian,
       (app.today() - make_interval(years => v.age, months => v.months))::date,
       v.height, v.target, app.today() - v.started, app.today() + v.ends_in
from (values
  -- id, dietitian, age, extra months, height, target, days since start, days left
  (5,  1, 31, 4, 166, 1700, 44, 46),
  (6,  1, 27, 2, 162, 1600, 60, 30),
  (7,  1, 38, 7, 180, 1750, 75, 52),
  (8,  1, 45, 1, 168, 1500, 40, 80),
  (9,  1, 29, 9, 183, 1800, 33, 57),
  (10, 1, 34, 5, 170, 1550, 84, 6),
  (11, 1, 52, 3, 176, 1700, 90, 40),
  (12, 1, 24, 8, 160, 1450, 25, 65),
  (13, 2, 41, 2, 178, 1800, 50, 70),
  (14, 2, 36, 6, 165, 1500, 48, 42),
  (15, 2, 30, 1, 181, 1800, 65, 25),
  (16, 2, 33, 4, 172, 1650, 70, 110)
) as v (id, dietitian, age, months, height, target, started, ends_in);

insert into client_allergy (client_id, allergen_id)
select v.id, a.allergen_id
from (values (5, 'tree nuts'), (6, 'dairy'), (7, 'shellfish'), (8, 'eggs'), (9, 'peanuts'),
             (10, 'fish'), (11, 'sesame'), (14, 'dairy'), (15, 'soy')) as v (id, allergen)
join allergen a on a.name = v.allergen;

-- Seven weekly weigh-ins each, the latest on Monday of this week.
insert into weight_log (client_id, day, kg)
select v.id, app.week_start(app.today()) - 7 * (7 - w.n)::integer, w.kg
from (values
  (5,  array[74.0, 73.6, 73.1, 73.2, 72.5, 72.0, 71.4]),
  (6,  array[64.8, 64.5, 64.4, 63.9, 63.6, 63.5, 63.1]),
  (7,  array[82.0, 82.1, 82.3, 82.6, 83.1, 83.5, 84.0]),
  (8,  array[78.4, 77.9, 77.8, 77.1, 76.8, 76.6, 76.0]),
  (9,  array[96.2, 95.1, 94.6, 93.8, 93.0, 92.7, 91.9]),
  (10, array[61.5, 61.2, 61.3, 60.8, 60.6, 60.7, 60.4]),
  (11, array[91.0, 90.6, 90.7, 90.1, 89.8, 89.9, 89.5]),
  (12, array[55.2, 55.4, 55.3, 55.6, 55.5, 55.7, 55.6]),
  (13, array[88.3, 87.6, 87.1, 86.7, 86.0, 85.8, 85.2]),
  (14, array[69.0, 68.8, 68.1, 68.0, 67.6, 67.1, 66.9]),
  (15, array[93.5, 93.0, 92.1, 91.8, 91.2, 90.6, 90.1]),
  (16, array[72.4, 72.2, 72.3, 71.9, 71.8, 71.9, 71.6])
) as v (id, series)
cross join lateral unnest(v.series) with ordinality as w (kg, n);

-- Visits. Days are counted from the demo day, a Wednesday.
insert into visit (client_id, dietitian_id, starts_at, status, note)
select v.client, c.dietitian_id, app.today() + v.days + v.at, v.status::visit_status, v.note
from (values
  (5,  -28, time '10:00', 'accepted',  'First visit'),
  (5,   -7, time '10:00', 'accepted',  'Two week review'),
  (5,    2, time '10:00', 'accepted',  'Progress check'),
  (6,    0, time '09:30', 'accepted',  'Dairy free swaps'),
  (7,    0, time '11:00', 'accepted',  'Weight has been going up'),
  (8,    0, time '14:00', 'accepted',  null),
  (7,   14, time '10:00', 'accepted',  'Monthly review'),
  (8,  -14, time '14:00', 'accepted',  null),
  (6,  -21, time '09:00', 'accepted',  null),
  (10, -12, time '15:00', 'accepted',  null),
  (10,   5, time '09:00', 'accepted',  'Renewal'),
  (11, -42, time '12:00', 'accepted',  null),
  (12,   1, time '11:30', 'requested', 'Can we talk about snacks?'),
  (9,    5, time '15:00', 'requested', 'I train on Mondays now'),
  (9,  -13, time '16:00', 'accepted',  null),
  (13,   0, time '10:00', 'accepted',  null),
  (14,  -6, time '11:00', 'accepted',  null),
  (15,   6, time '13:00', 'accepted',  null),
  (16,  -8, time '09:30', 'accepted',  null)
) as v (client, days, at, status, note)
join client c on c.person_id = v.client;

insert into message (sender_id, recipient_id, body, sent_at)
select v.sender, v.recipient, v.body, app.today() - v.ago + v.at
from (values
  (1, 5, 'Your week is ready. Sunday dinner is still open if you have a wish.', 2, time '17:05'),
  (5, 1, 'Thank you. Could Sunday be something light?',                         2, time '18:40'),
  (1, 5, 'Of course. A soup or a salad. I will add it.',                        1, time '09:12'),
  (5, 1, 'The salmon last week was lovely.',                                    1, time '20:03'),
  (7, 1, 'Long week at work, I ate out a few times.',                           1, time '21:30'),
  (1, 7, 'That happens. Let us go through it when you come in.',                0, time '08:15'),
  (12, 1, 'Is fruit between meals fine?',                                       0, time '07:50'),
  (10, 1, 'I would like to renew for another three months.',                    3, time '13:20'),
  (13, 2, 'Can lunch be packed to take away?',                                  1, time '11:00'),
  (2, 13, 'Yes, I told the kitchen.',                                           1, time '11:25')
) as v (sender, recipient, body, ago, at);
