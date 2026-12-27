-- Ingredients. Energy (kcal), protein, carbohydrate and fat are per 100 g, taken from
-- USDA FoodData Central, SR Legacy (public domain, https://fdc.nal.usda.gov). The id
-- beside each row opens the source entry. Rows without an id are approximate.
-- Prices are invented demo prices in dollars per 100 g. Stock is set in 09_week.sql.

insert into allergen (name) values
  ('dairy'), ('eggs'), ('fish'), ('gluten'), ('peanuts'), ('sesame'), ('shellfish'), ('soy'), ('tree nuts');

insert into ingredient (name, kcal_per_100, protein_per_100, carbs_per_100, fat_per_100, price_per_100, reorder_at, fdc_id, source) values
  ('Greek yogurt', 73, 9.95, 3.94, 1.92, 0.65, 800, 170903, 'USDA SR Legacy: Yogurt, Greek, plain, lowfat'),
  ('Milk', 61, 3.15, 4.8, 3.25, 0.14, 1000, 171265, 'USDA SR Legacy: Milk, whole, 3.25% milkfat, with added vitamin D'),
  ('Halloumi', 321, 21.2, 2.2, 25.6, 1.60, 400, null, 'approximate: no matching USDA SR Legacy entry, typical label values'),
  ('Feta', 265, 14.2, 3.88, 21.5, 1.30, 300, 173420, 'USDA SR Legacy: Cheese, feta'),
  ('Parmesan', 392, 35.8, 3.22, 25, 2.40, 200, 170848, 'USDA SR Legacy: Cheese, parmesan, hard'),
  ('Egg', 143, 12.6, 0.72, 9.51, 0.45, 1200, 171287, 'USDA SR Legacy: Egg, whole, raw, fresh'),
  ('Chicken breast', 120, 22.5, 0, 2.62, 0.95, 1500, 171077, 'USDA SR Legacy: Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw'),
  ('Beef sirloin', 135, 21.9, 0, 4.62, 1.80, 800, 174763, 'USDA SR Legacy: Beef, top sirloin, steak, separable lean only, trimmed to 1/8" fat, choice, raw'),
  ('Lean ground beef', 176, 20, 0, 10, 1.20, 600, 174030, 'USDA SR Legacy: Beef, ground, 90% lean meat / 10% fat, raw'),
  ('Salmon fillet', 208, 20.4, 0, 13.4, 2.60, 600, 175167, 'USDA SR Legacy: Fish, salmon, Atlantic, farmed, raw'),
  ('Tuna in water', 116, 25.5, 0, 0.82, 1.50, 400, 171986, 'USDA SR Legacy: Fish, tuna, light, canned in water, without salt, drained solids'),
  ('Shrimp, cooked', 99, 24, 0.2, 0.28, 2.20, 500, 175180, 'USDA SR Legacy: Crustaceans, shrimp, cooked'),
  ('Rolled oats', 379, 13.2, 67.7, 6.52, 0.25, 600, 173904, 'USDA SR Legacy: Cereals, oats, regular and quick, not fortified, dry'),
  ('Whole wheat bread', 252, 12.4, 42.7, 3.5, 0.40, 500, 172688, 'USDA SR Legacy: Bread, whole-wheat, commercially prepared'),
  ('Pita bread', 275, 9.1, 55.7, 1.2, 0.35, 600, 174915, 'USDA SR Legacy: Bread, pita, white, enriched'),
  ('Spaghetti, dry', 371, 13, 74.7, 1.51, 0.30, 500, 169736, 'USDA SR Legacy: Pasta, dry, enriched'),
  ('Wheat flour', 364, 10.3, 76.3, 0.98, 0.12, 500, 169761, 'USDA SR Legacy: Wheat flour, white, all-purpose, unenriched'),
  ('Basmati rice, dry', 365, 7.13, 80, 0.66, 0.35, 1000, 169756, 'USDA SR Legacy: Rice, white, long-grain, regular, raw, unenriched'),
  ('Quinoa, dry', 368, 14.1, 64.2, 6.07, 0.90, 400, 168874, 'USDA SR Legacy: Quinoa, uncooked'),
  ('Red lentils, dry', 352, 24.6, 63.4, 1.06, 0.40, 500, 172420, 'USDA SR Legacy: Lentils, raw'),
  ('Chickpeas, cooked', 164, 8.86, 27.4, 2.59, 0.30, 800, 173757, 'USDA SR Legacy: Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, without salt'),
  ('Falafel', 333, 13.3, 31.8, 17.8, 0.80, 500, 172455, 'USDA SR Legacy: Falafel, home-prepared'),
  ('Tahini', 595, 17, 21.2, 53.8, 1.10, 200, 170189, 'USDA SR Legacy: Seeds, sesame butter, tahini, from roasted and toasted kernels (most common type)'),
  ('Soy sauce', 53, 8.14, 4.93, 0.57, 0.60, 200, 174277, 'USDA SR Legacy: Soy sauce made from soy and wheat (shoyu)'),
  ('Almonds', 579, 21.2, 21.6, 49.9, 1.90, 250, 170567, 'USDA SR Legacy: Nuts, almonds'),
  ('Walnuts', 654, 15.2, 13.7, 65.2, 2.10, 250, 170187, 'USDA SR Legacy: Nuts, walnuts, english'),
  ('Honey', 304, 0.3, 82.4, 0, 1.00, 300, 169640, 'USDA SR Legacy: Honey'),
  ('Maple syrup', 260, 0.04, 67, 0.06, 1.80, 200, 169661, 'USDA SR Legacy: Syrups, maple'),
  ('Olive oil', 884, 0, 0, 100, 1.20, 600, 171413, 'USDA SR Legacy: Oil, olive, salad or cooking'),
  ('Coconut milk', 197, 2.02, 2.81, 21.3, 0.50, 400, 170173, 'USDA SR Legacy: Nuts, coconut milk, canned (liquid expressed from grated meat and water)'),
  ('Olives', 116, 0.84, 6.04, 10.9, 0.90, 200, 169094, 'USDA SR Legacy: Olives, ripe, canned (small-extra large)'),
  ('Curry powder', 325, 14.3, 55.8, 14, 2.00, 60, 170924, 'USDA SR Legacy: Spices, curry powder'),
  ('Cumin', 375, 17.8, 44.2, 22.3, 2.00, 60, 170923, 'USDA SR Legacy: Spices, cumin seed'),
  ('Cinnamon', 247, 3.99, 80.6, 1.24, 2.20, 40, 171320, 'USDA SR Legacy: Spices, cinnamon, ground'),
  ('Sumac', 240, 4.6, 60.0, 5.5, 3.00, 30, null, 'approximate: no matching USDA SR Legacy entry, typical label values'),
  ('Strawberries', 32, 0.67, 7.68, 0.3, 0.60, 500, 167762, 'USDA SR Legacy: Strawberries, raw'),
  ('Blueberries', 57, 0.74, 14.5, 0.33, 1.40, 400, 171711, 'USDA SR Legacy: Blueberries, raw'),
  ('Banana', 89, 1.09, 22.8, 0.33, 0.20, 800, 173944, 'USDA SR Legacy: Bananas, raw'),
  ('Apple', 52, 0.26, 13.8, 0.17, 0.30, 600, 171688, 'USDA SR Legacy: Apples, raw, with skin (Includes foods for USDA''s Food Distribution Program)'),
  ('Lemon juice', 22, 0.35, 6.9, 0.24, 0.50, 300, 167747, 'USDA SR Legacy: Lemon juice, raw'),
  ('Avocado', 160, 2, 8.53, 14.7, 1.10, 600, 171705, 'USDA SR Legacy: Avocados, raw, all commercial varieties'),
  ('Tomato', 18, 0.88, 3.89, 0.2, 0.25, 2000, 170457, 'USDA SR Legacy: Tomatoes, red, ripe, raw, year round average'),
  ('Cucumber', 10, 0.59, 2.16, 0.16, 0.20, 1200, 169225, 'USDA SR Legacy: Cucumber, peeled, raw'),
  ('Romaine lettuce', 17, 1.23, 3.29, 0.3, 0.35, 800, 169247, 'USDA SR Legacy: Lettuce, cos or romaine, raw'),
  ('Red pepper', 26, 0.99, 6.03, 0.3, 0.55, 800, 170108, 'USDA SR Legacy: Peppers, sweet, red, raw'),
  ('Green pepper', 20, 0.86, 4.64, 0.17, 0.45, 500, 170427, 'USDA SR Legacy: Peppers, sweet, green, raw'),
  ('Onion', 40, 1.1, 9.34, 0.1, 0.15, 1000, 170000, 'USDA SR Legacy: Onions, raw'),
  ('Garlic', 149, 6.36, 33.1, 0.5, 0.80, 100, 169230, 'USDA SR Legacy: Garlic, raw'),
  ('Carrot', 41, 0.93, 9.58, 0.24, 0.15, 500, 170393, 'USDA SR Legacy: Carrots, raw'),
  ('Potato', 77, 2.05, 17.5, 0.09, 0.18, 1200, 170026, 'USDA SR Legacy: Potatoes, flesh and skin, raw'),
  ('Green beans', 31, 1.83, 6.97, 0.22, 0.50, 800, 169961, 'USDA SR Legacy: Beans, snap, green, raw'),
  ('Broccoli', 34, 2.82, 6.64, 0.37, 0.45, 500, 170379, 'USDA SR Legacy: Broccoli, raw'),
  ('Cuttlefish', 79, 16.2, 0.82, 0.7, 1.90, 300, 174215, 'USDA SR Legacy: Mollusks, cuttlefish, mixed species, raw'),
  ('Artichoke', 47, 3.27, 10.5, 0.15, 0.90, 300, 169205, 'USDA SR Legacy: Artichokes, (globe or french), raw'),
  ('Flat mushrooms', 22, 2.11, 3.87, 0.35, 0.80, 400, 169255, 'USDA SR Legacy: Mushrooms, portabella, raw'),
  ('Asparagus', 20, 2.2, 3.88, 0.12, 0.90, 300, 168389, 'USDA SR Legacy: Asparagus, raw'),
  ('Spinach', 23, 2.86, 3.63, 0.39, 0.60, 200, 168462, 'USDA SR Legacy: Spinach, raw'),
  ('Yellow pepper', 27, 1.0, 6.32, 0.21, 0.55, 300, 169383, 'USDA SR Legacy: Peppers, sweet, yellow, raw'),
  ('Pickles', 12, 0.5, 2.41, 0.3, 0.45, 200, 168558, 'USDA SR Legacy: Pickles, cucumber, dill or kosher dill'),
  ('Raisins', 299, 3.3, 79.3, 0.25, 0.80, 150, 168165, 'USDA SR Legacy: Raisins, dark, seedless (Includes foods for USDA''s Food Distribution Program)'),
  ('Coconut flakes', 660, 6.88, 23.6, 64.5, 1.40, 100, 170170, 'USDA SR Legacy: Nuts, coconut meat, dried (desiccated), not sweetened'),
  ('Coriander', 23, 2.13, 3.67, 0.52, 1.00, 60, 169997, 'USDA SR Legacy: Coriander (cilantro) leaves, raw'),
  ('Parsley', 36, 2.97, 6.33, 0.79, 0.80, 150, 170416, 'USDA SR Legacy: Parsley, fresh'),
  ('Mint', 44, 3.29, 8.41, 0.73, 1.20, 60, 173475, 'USDA SR Legacy: Spearmint, fresh'),
  ('Basil', 23, 3.15, 2.65, 0.64, 1.60, 100, 172232, 'USDA SR Legacy: Basil, fresh'),
  ('Dill', 43, 3.46, 7.02, 1.12, 1.40, 60, 172233, 'USDA SR Legacy: Dill weed, fresh');

-- Liquids are poured, so they are counted in ml. The demo treats 1 ml as 1 g.
update ingredient set unit = 'ml' where name in ('Milk', 'Coconut milk', 'Olive oil', 'Lemon juice', 'Soy sauce');

insert into ingredient_allergen (ingredient_id, allergen_id)
select i.ingredient_id, a.allergen_id
from (values
  ('Greek yogurt', 'dairy'),
  ('Milk', 'dairy'),
  ('Halloumi', 'dairy'),
  ('Feta', 'dairy'),
  ('Parmesan', 'dairy'),
  ('Egg', 'eggs'),
  ('Salmon fillet', 'fish'),
  ('Tuna in water', 'fish'),
  ('Shrimp, cooked', 'shellfish'),
  ('Cuttlefish', 'shellfish'),
  ('Rolled oats', 'gluten'),
  ('Whole wheat bread', 'gluten'),
  ('Pita bread', 'gluten'),
  ('Spaghetti, dry', 'gluten'),
  ('Wheat flour', 'gluten'),
  ('Tahini', 'sesame'),
  ('Soy sauce', 'gluten'),
  ('Soy sauce', 'soy'),
  ('Almonds', 'tree nuts'),
  ('Walnuts', 'tree nuts')
) as v (ingredient, allergen)
join ingredient i on i.name = v.ingredient
join allergen a on a.name = v.allergen;
