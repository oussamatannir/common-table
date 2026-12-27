export type Token = { kind: 'keyword' | 'string' | 'number' | 'comment' | 'param' | 'call' | 'text'; text: string };

const KEYWORDS = new Set(
  'select from where and or not in is null join left right inner outer on using group by order having limit offset insert into values update set delete returning begin commit rollback create table view index trigger function policy alter drop constraint primary key foreign references check unique exclude with as case when then else end between like ilike exists distinct union all any asc desc true false for to local role read only transaction grant revoke security enable force interval date time timestamp default'.split(' '),
);
const PATTERN = /(--[^\n]*|\/\*[\s\S]*?\*\/)|('(?:[^']|'')*'?)|(\$\d+)|(\d+(?:\.\d+)?)|([A-Za-z_][A-Za-z0-9_]*)(?=(\s*\()?)|(\s+|.)/g;

export function tokenize(sql: string): Token[] {
  const out: Token[] = [];
  for (const m of sql.matchAll(PATTERN)) {
    const [text, comment, string, param, number, word, paren] = m;
    const kind: Token['kind'] = comment ? 'comment' : string ? 'string' : param ? 'param' : number ? 'number' : word ? (KEYWORDS.has(word.toLowerCase()) ? 'keyword' : paren !== undefined ? 'call' : 'text') : 'text';
    const previous = out[out.length - 1];
    if (kind === 'text' && previous?.kind === 'text') previous.text += text;
    else out.push({ kind, text });
  }
  return out;
}
