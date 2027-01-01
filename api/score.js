// Guarda por unas horas el último marcador de cada teléfono principal, para mostrarlo en otro.
import { getCache, waitUntil } from '@vercel/functions';
import { codeFor, cleanCode } from '../code.js';
import { isDev, phoneId } from './_token.js';
import { flushLate } from './_mail.js';
import { phoneState } from './_phones.js';

const TTL = 6 * 3600;
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const oneOf = (v, list) => list.includes(v);

export async function GET(request) {
  const code = cleanCode(new URL(request.url, 'http://x').searchParams.get('c') || '');
  if (code.length !== 6) return json({ error: 'code' }, 400);
  const s = await getCache().get('score:' + code);
  const token = request.headers.get('x-dev'), dev = !!s && isDev(token, code, s.id);
  // Sin compartir, solo lo ve el dueño con el enlace de ese partido
  if (!s || (!s.pub && !dev)) return json({ error: s && token ? 'gone' : 'empty' }, s && token ? 410 : 404);
  const { id, pub, phone, ...score } = s;
  return json({ ...score, age: Math.max(0, Date.now() - s.at), ...(dev ? { dev: true, id } : {}) });
}

export async function POST(request) {
  const text = await request.text();
  if (text.length > 4000) return json({ error: 'size' }, 413);
  let b;
  try { b = JSON.parse(text); } catch { return json({ error: 'json' }, 400); }
  const ok = b && /^[0-9a-f]{32}$/.test(b.key) && /^[0-8]{0,2000}$/.test(b.log) && Array.isArray(b.names) && b.names.length === 2
    && b.names.every(n => typeof n === 'string' && n.length > 0 && n.length <= 30) && oneOf(b.first, [0, 1, 2, 3])
    && oneOf(b.deuce, ['uno', 'oro', 'star', 'clasico']) && oneOf(b.third, ['full', 'super']) && oneOf(b.sides, [undefined, 'set', 'ambos', 'regla'])
    && (b.players === undefined || (Array.isArray(b.players) && b.players.length === 4 && b.players.every(n => typeof n === 'string' && n.length <= 12)));
  if (!ok || !(b.id === undefined || /^[0-9a-f]{32}$/.test(b.id))) return json({ error: 'data' }, 400);
  const { log, names, players, first, deuce, third, sides, id = '', pub = true } = b;
  const code = await codeFor(b.key), cache = getCache();
  // Un partido nuevo solo lo abre un teléfono aprobado. El que ya está en curso sigue.
  const before = id ? await cache.get('score:' + code) : null;
  if (!before || before.id !== id) {
    const { state } = await phoneState(b.key, b.pass);
    if (state !== 'ok') return json({ error: 'phone', state }, state === 'error' ? 503 : 403);
  }
  // De qué teléfono es, para la lista de partidos en juego del dueño
  const phone = phoneId(b.key);
  if (!before || before.id !== id || !before.phone) await cache.set('live:' + phone, code, { ttl: 2 * TTL });
  await cache.set('score:' + code, { id, phone, pub: pub !== false, log, names, players, first, deuce, third, sides, at: Date.now() }, { ttl: TTL });
  waitUntil(flushLate().catch(e => console.error(e))); // avisos por email que no salieron
  const end = id ? await cache.get('end:' + code) : null; // orden de terminar a distancia
  return json({ ok: true, ...(end && end.id === id ? { end: end.at } : {}) });
}
