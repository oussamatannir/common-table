-- The twenty meals. Calories are never typed: they follow from these amounts (grams per portion).

insert into meal (slug, name, description, created_by)
select v.slug, v.name, v.description, p.person_id
from (values
  ('yogurt-berries', 'Yogurt, berries and oats', 'Thick yogurt with strawberries, blueberries, nut-free oat granola, coconut flakes and honey.', 'Maya'),
  ('avocado-egg-toast', 'Avocado and egg toast', 'Two poached eggs and sliced avocado on dark whole wheat toast.', 'Maya'),
  ('apple-porridge', 'Apple cinnamon porridge', 'Oats cooked in milk with shredded apple, raisins, cinnamon and a little honey.', 'Maya'),
  ('almond-granola', 'Almond granola bowl', 'Oat and almond granola over yogurt with blueberries.', 'Karim'),
  ('shakshuka', 'Shakshuka', 'Eggs set in a tomato and pepper sauce with cumin and white cheese.', 'Maya'),
  ('banana-pancakes', 'Banana pancakes', 'Small pancakes with banana slices, blueberries and a little maple syrup.', 'Karim'),
  ('lemon-chicken', 'Lemon chicken and green beans', 'Chicken breast in lemon and garlic with green beans and fresh tomatoes.', 'Maya'),
  ('lentil-soup', 'Lentil and vegetable soup', 'Lentils with onion, carrot, spinach and cumin, finished with lemon.', 'Maya'),
  ('quinoa-salad', 'Quinoa and vegetable salad', 'Quinoa with avocado, tomato, cucumber, red onion, coriander and lemon.', 'Maya'),
  ('halloumi-salad', 'Halloumi and mushroom salad', 'Flat mushrooms topped with grilled halloumi, on salad with tomato and dressing.', 'Karim'),
  ('herb-salmon', 'Baked salmon with herbs', 'Salmon baked with dill and parsley, with broccoli, asparagus and lemon.', 'Maya'),
  ('chickpea-curry', 'Chickpea curry and rice', 'Chickpeas in a mild tomato and coconut curry with fresh coriander, over rice.', 'Maya'),
  ('beef-peppers', 'Beef and pepper stir-fry', 'Strips of sirloin with peppers and onion over rice.', 'Karim'),
  ('walnut-pesto-pasta', 'Walnut pesto pasta', 'Spaghetti in a basil and walnut pesto with parmesan.', 'Maya'),
  ('fattoush', 'Fattoush', 'Lettuce, tomato and yellow pepper with toasted flatbread, sumac and lemon.', 'Maya'),
  ('tuna-nicoise', 'Tuna nicoise salad', 'Tuna with egg, green beans, tomatoes, potatoes and olives.', 'Karim'),
  ('shrimp-rice', 'Shrimp and artichoke rice', 'Rice with shrimp, cuttlefish and artichokes, garlic and lemon.', 'Maya'),
  ('stuffed-peppers', 'Stuffed peppers', 'Peppers filled with lean beef, rice and tomato.', 'Maya'),
  ('chicken-skewers', 'Chicken skewers and rice', 'Yogurt-marinated chicken skewers with peppers, rice, flatbread and yogurt sauce.', 'Maya'),
  ('falafel-plate', 'Falafel plate with tahini', 'Falafel with hummus, chickpeas, pickles, salad and tahini sauce.', 'Maya')
) as v (slug, name, description, author)
join person p on p.role = 'dietitian' and p.full_name like v.author || ' %';

insert into meal_slot (meal_id, slot)
select m.meal_id, v.slot::meal_time
from (values
  ('yogurt-berries', 'breakfast'),
  ('avocado-egg-toast', 'breakfast'),
  ('apple-porridge', 'breakfast'),
  ('almond-granola', 'breakfast'),
  ('shakshuka', 'breakfast'),
  ('banana-pancakes', 'breakfast'),
  ('lemon-chicken', 'lunch'),
  ('lemon-chicken', 'dinner'),
  ('lentil-soup', 'lunch'),
  ('lentil-soup', 'dinner'),
  ('quinoa-salad', 'lunch'),
  ('quinoa-salad', 'dinner'),
  ('halloumi-salad', 'lunch'),
  ('halloumi-salad', 'dinner'),
  ('herb-salmon', 'lunch'),
  ('herb-salmon', 'dinner'),
  ('chickpea-curry', 'lunch'),
  ('chickpea-curry', 'dinner'),
  ('beef-peppers', 'lunch'),
  ('beef-peppers', 'dinner'),
  ('walnut-pesto-pasta', 'lunch'),
  ('walnut-pesto-pasta', 'dinner'),
  ('fattoush', 'lunch'),
  ('fattoush', 'dinner'),
  ('tuna-nicoise', 'lunch'),
  ('tuna-nicoise', 'dinner'),
  ('shrimp-rice', 'lunch'),
  ('shrimp-rice', 'dinner'),
  ('stuffed-peppers', 'lunch'),
  ('stuffed-peppers', 'dinner'),
  ('chicken-skewers', 'lunch'),
  ('chicken-skewers', 'dinner'),
  ('falafel-plate', 'lunch'),
  ('falafel-plate', 'dinner')
) as v (slug, slot)
join meal m using (slug);

insert into meal_ingredient (meal_id, ingredient_id, quantity)
select m.meal_id, i.ingredient_id, v.grams
from (values
  ('yogurt-berries', 'Greek yogurt', 220), ('yogurt-berries', 'Strawberries', 60), ('yogurt-berries', 'Blueberries', 50), ('yogurt-berries', 'Rolled oats', 30), ('yogurt-berries', 'Honey', 12), ('yogurt-berries', 'Coconut flakes', 10),
  ('avocado-egg-toast', 'Whole wheat bread', 60), ('avocado-egg-toast', 'Avocado', 80), ('avocado-egg-toast', 'Egg', 100), ('avocado-egg-toast', 'Lemon juice', 5),
  ('apple-porridge', 'Milk', 200), ('apple-porridge', 'Apple', 120), ('apple-porridge', 'Rolled oats', 45), ('apple-porridge', 'Raisins', 20), ('apple-porridge', 'Honey', 5), ('apple-porridge', 'Cinnamon', 2),
  ('almond-granola', 'Greek yogurt', 160), ('almond-granola', 'Blueberries', 60), ('almond-granola', 'Rolled oats', 35), ('almond-granola', 'Almonds', 20), ('almond-granola', 'Honey', 12),
  ('shakshuka', 'Tomato', 220), ('shakshuka', 'Egg', 120), ('shakshuka', 'Red pepper', 80), ('shakshuka', 'Onion', 50), ('shakshuka', 'Feta', 30), ('shakshuka', 'Olive oil', 9), ('shakshuka', 'Garlic', 5), ('shakshuka', 'Cumin', 2), ('shakshuka', 'Parsley', 5),
  ('banana-pancakes', 'Banana', 110), ('banana-pancakes', 'Egg', 60), ('banana-pancakes', 'Wheat flour', 40), ('banana-pancakes', 'Maple syrup', 15), ('banana-pancakes', 'Olive oil', 5), ('banana-pancakes', 'Blueberries', 50),
  ('lemon-chicken', 'Chicken breast', 190), ('lemon-chicken', 'Green beans', 170), ('lemon-chicken', 'Tomato', 150), ('lemon-chicken', 'Olive oil', 18), ('lemon-chicken', 'Lemon juice', 20), ('lemon-chicken', 'Garlic', 5),
  ('lentil-soup', 'Red lentils, dry', 80), ('lentil-soup', 'Onion', 60), ('lentil-soup', 'Carrot', 80), ('lentil-soup', 'Spinach', 50), ('lentil-soup', 'Olive oil', 10), ('lentil-soup', 'Lemon juice', 15), ('lentil-soup', 'Cumin', 2),
  ('quinoa-salad', 'Quinoa, dry', 70), ('quinoa-salad', 'Avocado', 60), ('quinoa-salad', 'Tomato', 90), ('quinoa-salad', 'Cucumber', 80), ('quinoa-salad', 'Onion', 25), ('quinoa-salad', 'Coriander', 5), ('quinoa-salad', 'Olive oil', 8), ('quinoa-salad', 'Lemon juice', 15),
  ('halloumi-salad', 'Halloumi', 100), ('halloumi-salad', 'Flat mushrooms', 160), ('halloumi-salad', 'Romaine lettuce', 70), ('halloumi-salad', 'Tomato', 100), ('halloumi-salad', 'Cucumber', 50), ('halloumi-salad', 'Olive oil', 14), ('halloumi-salad', 'Lemon juice', 10),
  ('herb-salmon', 'Salmon fillet', 170), ('herb-salmon', 'Broccoli', 150), ('herb-salmon', 'Asparagus', 100), ('herb-salmon', 'Olive oil', 12), ('herb-salmon', 'Lemon juice', 15), ('herb-salmon', 'Dill', 5), ('herb-salmon', 'Parsley', 5),
  ('chickpea-curry', 'Chickpeas, cooked', 130), ('chickpea-curry', 'Tomato', 120), ('chickpea-curry', 'Basmati rice, dry', 50), ('chickpea-curry', 'Coconut milk', 60), ('chickpea-curry', 'Onion', 60), ('chickpea-curry', 'Curry powder', 5), ('chickpea-curry', 'Garlic', 5), ('chickpea-curry', 'Coriander', 5),
  ('beef-peppers', 'Beef sirloin', 140), ('beef-peppers', 'Red pepper', 90), ('beef-peppers', 'Green pepper', 80), ('beef-peppers', 'Onion', 50), ('beef-peppers', 'Basmati rice, dry', 65), ('beef-peppers', 'Olive oil', 10), ('beef-peppers', 'Soy sauce', 15), ('beef-peppers', 'Garlic', 5),
  ('walnut-pesto-pasta', 'Spaghetti, dry', 75), ('walnut-pesto-pasta', 'Walnuts', 20), ('walnut-pesto-pasta', 'Parmesan', 12), ('walnut-pesto-pasta', 'Basil', 20), ('walnut-pesto-pasta', 'Olive oil', 10), ('walnut-pesto-pasta', 'Garlic', 4),
  ('fattoush', 'Romaine lettuce', 90), ('fattoush', 'Tomato', 140), ('fattoush', 'Yellow pepper', 90), ('fattoush', 'Pita bread', 80), ('fattoush', 'Olive oil', 20), ('fattoush', 'Lemon juice', 15), ('fattoush', 'Parsley', 10), ('fattoush', 'Mint', 5), ('fattoush', 'Sumac', 3),
  ('tuna-nicoise', 'Tuna in water', 100), ('tuna-nicoise', 'Potato', 180), ('tuna-nicoise', 'Green beans', 90), ('tuna-nicoise', 'Egg', 60), ('tuna-nicoise', 'Tomato', 80), ('tuna-nicoise', 'Romaine lettuce', 50), ('tuna-nicoise', 'Olives', 25), ('tuna-nicoise', 'Olive oil', 10), ('tuna-nicoise', 'Lemon juice', 10),
  ('shrimp-rice', 'Shrimp, cooked', 90), ('shrimp-rice', 'Cuttlefish', 70), ('shrimp-rice', 'Artichoke', 80), ('shrimp-rice', 'Basmati rice, dry', 65), ('shrimp-rice', 'Olive oil', 12), ('shrimp-rice', 'Garlic', 8), ('shrimp-rice', 'Lemon juice', 15), ('shrimp-rice', 'Parsley', 8),
  ('stuffed-peppers', 'Red pepper', 200), ('stuffed-peppers', 'Lean ground beef', 110), ('stuffed-peppers', 'Basmati rice, dry', 55), ('stuffed-peppers', 'Tomato', 100), ('stuffed-peppers', 'Onion', 40), ('stuffed-peppers', 'Olive oil', 8), ('stuffed-peppers', 'Cumin', 2), ('stuffed-peppers', 'Parsley', 8),
  ('chicken-skewers', 'Chicken breast', 150), ('chicken-skewers', 'Greek yogurt', 60), ('chicken-skewers', 'Pita bread', 40), ('chicken-skewers', 'Basmati rice, dry', 40), ('chicken-skewers', 'Red pepper', 60), ('chicken-skewers', 'Green pepper', 50), ('chicken-skewers', 'Olive oil', 8), ('chicken-skewers', 'Lemon juice', 10),
  ('falafel-plate', 'Falafel', 100), ('falafel-plate', 'Chickpeas, cooked', 60), ('falafel-plate', 'Tahini', 18), ('falafel-plate', 'Pickles', 40), ('falafel-plate', 'Tomato', 80), ('falafel-plate', 'Cucumber', 60), ('falafel-plate', 'Romaine lettuce', 30), ('falafel-plate', 'Parsley', 10), ('falafel-plate', 'Lemon juice', 10)
) as v (slug, ingredient, grams)
join meal m using (slug)
join ingredient i on i.name = v.ingredient;
