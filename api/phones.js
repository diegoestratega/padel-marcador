// Página del dueño: ver la lista y aprobar o bloquear teléfonos.
import { isOwner, isPhone, phoneCode, sameSite } from './_token.js';
import { readPhones, readAsks, setPhone } from './_phones.js';

const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const ID = /^[0-9a-f]{24}$/;
const can = (token, id) => isOwner(token) || (ID.test(id || '') && isPhone(token, id));

export async function GET(request) {
  const token = request.headers.get('x-owner'), only = new URL(request.url, 'http://x').searchParams.get('p');
  if (!can(token, only)) return json({ error: 'token' }, 403);
  try {
    const list = await readPhones(true), asks = (await readAsks()).filter(a => !Object.hasOwn(list, a.id));
    const all = [...asks.map(a => ({ ...a, state: 'pending' })), ...Object.entries(list).map(([id, p]) => ({ id, ...p }))]
      .map(({ id, name, device, state, at }) => ({ id, name, device, state, at, code: phoneCode(id) }));
    return json({ owner: isOwner(token), phones: only ? all.filter(p => p.id === only) : all });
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
