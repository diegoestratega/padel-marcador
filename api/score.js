// Guarda por unas horas el último marcador de cada teléfono principal, para mostrarlo en otro.
import { getCache } from '@vercel/functions';
import { codeFor, cleanCode } from '../code.js';

const TTL = 6 * 3600;
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const oneOf = (v, list) => list.includes(v);

export async function GET(request) {
  const code = cleanCode(new URL(request.url, 'http://x').searchParams.get('c') || '');
  if (code.length !== 6) return json({ error: 'code' }, 400);
  const s = await getCache().get('score:' + code);
  return s ? json({ ...s, age: Math.max(0, Date.now() - s.at) }) : json({ error: 'empty' }, 404);
}

export async function POST(request) {
  const text = await request.text();
  if (text.length > 4000) return json({ error: 'size' }, 413);
  let b;
  try { b = JSON.parse(text); } catch { return json({ error: 'json' }, 400); }
  const ok = b && /^[0-9a-f]{32}$/.test(b.key) && /^[0-5]{0,2000}$/.test(b.log) && Array.isArray(b.names) && b.names.length === 2
    && b.names.every(n => typeof n === 'string' && n.length > 0 && n.length <= 30) && oneOf(b.first, [0, 1, 2, 3])
    && oneOf(b.deuce, ['uno', 'oro', 'star', 'clasico']) && oneOf(b.third, ['full', 'super']) && oneOf(b.sides, [undefined, 'set', 'ambos', 'regla'])
    && (b.players === undefined || (Array.isArray(b.players) && b.players.length === 4 && b.players.every(n => typeof n === 'string' && n.length <= 12)));
  if (!ok) return json({ error: 'data' }, 400);
  const { log, names, players, first, deuce, third, sides } = b;
  await getCache().set('score:' + await codeFor(b.key), { log, names, players, first, deuce, third, sides, at: Date.now() }, { ttl: TTL });
  return json({ ok: true });
}
