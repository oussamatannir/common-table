/** The agreement between the interface and the database worker. Changing it needs the lead's OK. */
export type Role = 'dietitian' | 'kitchen' | 'client';
export type Slot = 'breakfast' | 'lunch' | 'dinner';
export type TicketStatus = 'planned' | 'cooking' | 'ready' | 'served' | 'skipped';
/** Calendar day, YYYY-MM-DD. */
export type Day = string;
export interface Actor { role: Role; personId: number }

/** One statement as it really ran, for the "Behind this screen" drawer. */
export interface SqlStep { sql: string; params: unknown[]; rows: number; ms: number }
export interface Result<T> { data: T; sql: SqlStep[]; ms: number; ranAs: string }

/** App rules use CT codes; the rest are PostgreSQL's own (23P01 overlap, 23514 check, 42501 not allowed, 25006 read-only). */
export interface DbErrorShape {
  code: 'CT001' /* allergen */ | 'CT002' /* not enough stock */ | 'CT003' /* wrong status or not yours */ | (string & {});
  message: string; hint?: string; constraint?: string; sql: SqlStep[];
}

export interface MealFacts {
  mealId: number; slug: string; name: string; description: string; slots: Slot[];
  kcal: number; proteinG: number; carbsG: number; fatG: number; cost: number;
  allergens: string[]; portionsLeft: number;
}
export interface PlanEntry {
  entryId: number; clientId: number; day: Day; slot: Slot; status: TicketStatus; note: string | null;
  mealId: number; slug: string; mealName: string; kcal: number;
}
export interface ClientCard { clientId: number; name: string; age: number; heightCm: number; targetKcal: number; allergies: string[]; dietitianId: number; dietitianName: string; endsOn: Day }
export interface WeightPoint { day: Day; kg: number }
export interface Visit { visitId: number; clientId: number; clientName: string; startsAt: string /* YYYY-MM-DDTHH:MM */; minutes: number; status: 'requested' | 'accepted' | 'declined'; note: string | null }
export interface Message { messageId: number; mine: boolean; senderName: string; body: string; sentAt: string }
export interface Session { today: Day; weekStart: Day; people: { personId: number; name: string; role: Role }[] }

export interface WeekView {
  client: ClientCard; weekStart: Day; today: Day; entries: PlanEntry[];
  weights: WeightPoint[]; nextVisit: Visit | null;
  /** Every active meal. blockedBy lists the client's allergens it contains; empty means safe. */
  meals: (MealFacts & { blockedBy: string[] })[];
}
export interface Attention { clientId: number; clientName: string; kind: 'gaps' | 'weight_up' | 'ending' | 'no_visit'; detail: string }
export interface DietitianToday { today: Day; visits: Visit[]; requests: Visit[]; attention: Attention[] }
export interface ClientSummary extends ClientCard { filled: number; slots: number; latestKg: number; changeKg: number; nextVisit: string | null }
export interface Ingredient { ingredientId: number; name: string; unit: 'g' | 'ml'; kcalPer100: number; proteinPer100: number; carbsPer100: number; fatPer100: number; pricePer100: number; allergens: string[] }
export interface RecipeLine { ingredientId: number; quantity: number }
export interface MealDetail extends MealFacts { recipe: (RecipeLine & { name: string; unit: 'g' | 'ml' })[]; mine: boolean }
export interface Ticket { entryId: number; day: Day; slot: Slot; status: TicketStatus; clientName: string; allergies: string[]; mealId: number; slug: string; mealName: string; note: string | null; recipe: { name: string; quantity: number; unit: 'g' | 'ml' }[]; short: string[] /* ingredients missing right now */ }
export interface StockLine { ingredientId: number; name: string; unit: 'g' | 'ml'; stock: number; reserved: number; toBuy: number; reorderAt: number; pricePer100: number }
export interface Question { id: string; question: string; sql: string }
export interface Table { columns: string[]; rows: unknown[][] }
export interface BreakTest { id: string; title: string; attempt: string /* plain words */; sql: string; rule: string /* DDL or policy text that should stop it */; expectCode: string }
export interface BreakResult { stopped: boolean; code: string | null; message: string; hint: string | null; rowsAffected: number }
export interface SchemaTable { name: string; comment: string; rows: number; columns: { name: string; type: string; nullable: boolean; key: 'primary' | 'foreign' | null }[]; rules: { kind: 'primary key' | 'foreign key' | 'check' | 'unique' | 'exclusion' | 'trigger' | 'policy'; name: string; definition: string }[] }
export interface SchemaMap { tables: SchemaTable[]; links: { from: string; to: string; column: string }[] }

type NoArgs = Record<string, never>;
/** action: [arguments, returned data]. The role noted is who may call it; the database refuses the others. */
export interface Actions {
  // everyone
  session: [NoArgs, Session];
  nextDay: [NoArgs, Session];                                        // closes the day: open tickets of that day become served or skipped
  messages: [{ withPerson: number }, Message[]];
  sendMessage: [{ to: number; body: string }, Message[]];
  week: [{ clientId: number; weekStart: Day }, WeekView];            // client (self) or their dietitian
  setNote: [{ entryId: number; note: string | null }, PlanEntry];    // client or dietitian, only while planned
  // dietitian
  dietitianToday: [NoArgs, DietitianToday];
  clients: [NoArgs, ClientSummary[]];
  placeMeal: [{ clientId: number; day: Day; slot: Slot; mealId: number }, PlanEntry]; // dietitian anywhere from today; client only to replace a planned or skipped entry (same meal = undo a skip)
  removeEntry: [{ entryId: number }, null];
  fillGaps: [{ clientId: number; weekStart: Day }, PlanEntry[]];     // returns only the entries it added
  answerVisit: [{ visitId: number; accept: boolean }, Visit];
  mealList: [NoArgs, MealDetail[]];
  ingredients: [NoArgs, Ingredient[]];
  saveMeal: [{ mealId: number | null; name: string; description: string; slots: Slot[]; recipe: RecipeLine[] }, MealDetail];
  // kitchen
  service: [{ day: Day }, Ticket[]];
  advanceTicket: [{ entryId: number; to: 'cooking' | 'ready' | 'served' }, Ticket];
  stock: [NoArgs, StockLine[]];
  receiveDelivery: [{ lines: { ingredientId: number; quantity: number }[] }, StockLine[]];
  // client
  skipEntry: [{ entryId: number }, PlanEntry];
  logWeight: [{ kg: number }, WeightPoint[]];                        // one per day, logging again replaces it
  freeTimes: [{ day: Day }, string[]];                               // "HH:MM", 30 minute visits, 09:00 to 17:00, not at weekends
  requestVisit: [{ startsAt: string; note: string | null }, Visit];
  myVisits: [NoArgs, Visit[]];
  // database section, any role
  questions: [NoArgs, Question[]];
  ask: [{ sql: string }, Table];                                     // read-only role, read-only transaction, 200 rows, 3 s limit
  breakTests: [NoArgs, BreakTest[]];
  tryBreak: [{ id: string }, BreakResult];                           // always rolled back
  schemaMap: [NoArgs, SchemaMap];
}
export type ActionName = keyof Actions;

export type Boot = { step: 'download' | 'start' | 'schema' | 'people' | 'ready'; firstVisit: boolean; percent?: number /* of the download */ } | { step: 'blocked' /* open in another tab */ } | { step: 'failed'; message: string };
export interface Db {
  boot(onProgress: (b: Boot) => void): Promise<void>;
  takeOver(): Promise<void>;                                          // "Use it here"
  run<A extends ActionName>(actor: Actor, action: A, args: Actions[A][0]): Promise<Result<Actions[A][1]>>; // rejects with DbErrorShape
  onChange(listener: (tables: string[]) => void): () => void;         // fired once after each committed write
  reset(): Promise<void>;                                             // rebuild the demo from scratch
}
