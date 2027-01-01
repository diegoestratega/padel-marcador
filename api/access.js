// Un teléfono pregunta si puede llevar el marcador, o pide permiso al dueño con un nombre.
import { getCache } from '@vercel/functions';
import { codeFor } from '../code.js';
import { ownerToken, phoneToken, passFor, phoneCode, sameSite } from './_token.js';
import { phoneState, saveAsk, readPhones } from './_phones.js';
import { mailOwner, miami, esc, button, page } from './_mail.js';

const MAX_ASKS = 10, AGAIN = 3600000; // emails de pedidos por día, y cada cuánto puede repetirse el de un mismo teléfono
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const device = ua => /iphone|ipad/i.test(ua) ? 'iPhone o iPad' : /android/i.test(ua) ? 'Android' : 'Computadora u otro';

// Sirve para comprobar que la lista se puede leer
export async function GET() {
  try { await readPhones(); return json({ ok: true }); } catch (e) { console.error(e); return json({ ok: false }, 503); }
}

export async function POST(request) {
  if (!sameSite(request)) return json({ error: 'origin' }, 403);
  const raw = await request.text();
  if (raw.length > 500) return json({ error: 'size' }, 413);
  let b;
  try { b = JSON.parse(raw); } catch { return json({ error: 'json' }, 400); }
  if (!b || !/^[0-9a-f]{32}$/.test(b.key) || !(b.name === undefined || (typeof b.name === 'string' && b.name.length <= 20))) return json({ error: 'data' }, 400);
  const me = await phoneState(b.key, b.pass), code = phoneCode(me.id);
  if (me.state === 'ok') return json({ state: 'ok', name: me.name, code, pass: passFor(me.id) });
  const name = (b.name || '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  if (me.state === 'no' || me.state === 'error' || !name) return json({ state: me.state, code, mailed: !!me.ask?.mailed });

  const now = Date.now(), ask = { id: me.id, name, device: device(request.headers.get('user-agent') || ''), at: now, mailed: me.ask?.mailed || 0 };
  if (now - ask.mailed > AGAIN) {
    const cache = getCache(), day = 'asks:' + new Date().toISOString().slice(0, 10), count = (await cache.get(day)) || 0;
    if (count < MAX_ASKS) {
      const base = `https://${request.headers.get('host')}/telefonos.html#`;
      const one = `${base}t=${phoneToken(me.id)}&p=${me.id}&n=${encodeURIComponent(name)}`, all = `${base}t=${ownerToken()}`;
      const when = miami(now, { weekday: 'long', day: 'numeric', month: 'long' });
      const check = `El nombre lo escribió quien pide: si tenés dudas, preguntale a tu amigo qué código ve en su pantalla.`;
      const error = await mailOwner(`${name} quiere usar el marcador (código ${code})`,
        `${name} pide permiso para llevar el marcador.\n\nCódigo: ${code}\nTeléfono: ${ask.device}\n${when} (hora de Miami)\n\n${check}\n\nAprobar o rechazar:\n${one}\n\nVer todos los teléfonos:\n${all}\n\nLos enlaces son privados: no reenvíes este email.`,
        page(`<p style="font-size:20px"><b>${esc(name)}</b> pide permiso para llevar el marcador.</p><p>Código: <b style="font-size:20px">${code}</b><br>Teléfono: ${ask.device}<br>${when} (hora de Miami)</p><p>${check}</p>${button(one, 'Aprobar o rechazar')}<p><a href="${all}">Ver todos los teléfonos</a></p><p style="color:#51606E;font-size:14px">Los enlaces son privados: no reenvíes este email.</p>`));
      if (!error) { ask.mailed = now; await cache.set(day, count + 1, { ttl: 2 * 86400 }); }
    }
  }
  await saveAsk(ask);
  return json({ state: 'pending', code, mailed: ask.mailed > 0 });
}
