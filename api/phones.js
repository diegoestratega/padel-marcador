// Página del dueño: ver la lista y aprobar o bloquear teléfonos.
import { getCache } from '@vercel/functions';
import { compute } from '../engine.js';
import { isOwner, isPhone, phoneCode, devToken, sameSite } from './_token.js';
import { readPhones, readAsks, setPhone } from './_phones.js';

const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const ID = /^[0-9a-f]{24}$/;
const can = (token, id) => isOwner(token) || (ID.test(id || '') && isPhone(token, id));

// Partido en juego de un teléfono, o null. Sale del mismo marcador que usa la pantalla espejo.
async function live(id) {
  const cache = getCache(), code = await cache.get('live:' + id), s = code && await cache.get('score:' + code);
  if (!s || s.phone !== id) return null;
  const g = compute([...s.log].map(Number), s);
  if (g.over) return null;
  const sets = [...g.sets.map(x => x.g), ...(g.sup ? [] : [g.games])].map(x => x.join('-')).join('  ');
  const points = g.waiting ? 'Todavía no empezó' : g.golden ? 'Golden Point' : g.setEnd ? 'Fin de set' : (g.sup ? 'Super tie-break ' : g.tb ? 'Tie-break ' : '') + g.label.join('-');
  return { names: s.names, sets, points, age: Math.max(0, Date.now() - s.at), link: `./?ver=${code}#dev=${devToken(code, s.id)}` };
}

export async function GET(request) {
  const token = request.headers.get('x-owner'), only = new URL(request.url, 'http://x').searchParams.get('p');
  if (!can(token, only)) return json({ error: 'token' }, 403);
  try {
    const list = await readPhones(), asks = (await readAsks()).filter(a => !Object.hasOwn(list, a.id));
    const all = [...asks.map(a => ({ ...a, state: 'pending' })), ...Object.entries(list).map(([id, p]) => ({ id, ...p }))]
      .map(({ id, name, device, state, at }) => ({ id, name, device, state, at, code: phoneCode(id) }));
    const phones = only ? all.filter(p => p.id === only) : all;
    await Promise.all(phones.map(async p => { if (p.state !== 'pending') p.live = await live(p.id); }));
    return json({ owner: isOwner(token), phones });
  } catch (e) { console.error(e); return json({ error: 'store' }, 503); }
}

export async function POST(request) {
  if (!sameSite(request)) return json({ error: 'origin' }, 403);
  const raw = await request.text();
  if (raw.length > 500) return json({ error: 'size' }, 413);
  let b;
  try { b = JSON.parse(raw); } catch { return json({ error: 'json' }, 400); }
  if (!b || !ID.test(b.id) || !['ok', 'no'].includes(b.state) || !(b.name === undefined || (typeof b.name === 'string' && b.name.length <= 20))) return json({ error: 'data' }, 400);
  if (!can(request.headers.get('x-owner'), b.id)) return json({ error: 'token' }, 403);
  try {
    const ask = (await readAsks()).find(a => a.id === b.id);
    const p = await setPhone(b.id, b.state, { name: ask?.name || b.name?.trim(), device: ask?.device });
    return json({ ok: true, name: p.name, state: p.state });
  } catch (e) { console.error(e); return json({ error: 'store' }, 503); }
}
