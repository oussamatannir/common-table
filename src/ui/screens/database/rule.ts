/** Which lines of each rule did the stopping. The rule text itself comes from the catalog. */
const DECIDING: Record<string, RegExp> = {
  allergen: /join ingredient_allergen|join client_allergy|raise exception|clash\.meal|errcode = 'CT001'/i,
  'peek-weights': /using/i,
  'kitchen-weights': /weight_log/i,
  'negative-stock': /check/i,
  'double-booking': /exclude/i,
  'served-uncooked': /\('ready', 'served'\)|'A ticket cannot go|'The order is/,
  'negative-amount': /check/i,
  'delete-meal': /on delete restrict/i,
};

export const ruleLines = (id: string, rule: string) => rule.split('\n').map((text) => ({ text, hit: DECIDING[id]?.test(text) ?? false }));
