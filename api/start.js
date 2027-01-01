// Avisa por email al dueño de la app cuando empieza un partido.
// Si el email falla, el partido sigue igual y el aviso queda anotado para mandarlo después con el motivo.
import { getCache } from '@vercel/functions';
import { codeFor } from '../code.js';
import { devToken, phoneToken, phoneCode, sameSite } from './_token.js';
import { phoneState } from './_phones.js';
import { mailOwner, queueLate, pairs, miami, esc, button, page } from './_mail.js';

const DAY = 86400;
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request) {
  if (!sameSite(request)) return json({ error: 'origin' }, 403);
  const raw = await request.text();
  if (raw.length > 1000) return json({ error: 'size' }, 413);
  let b;
  try { b = JSON.parse(raw); } catch { return json({ error: 'json' }, 400); }
  const ok = b && /^[0-9a-f]{32}$/.test(b.id) && Number.isFinite(b.at) && Array.isArray(b.players) && b.players.length === 4
    && b.players.every(n => typeof n === 'string' && n.length <= 12)
    && /^[0-9a-f]{32}$/.test(b.key);
  if (!ok) return json({ error: 'data' }, 400);

  const cache = getCache(), code = await codeFor(b.key), phone = await phoneState(b.key, b.pass);
  if (phone.state !== 'ok' && (await cache.get('score:' + code))?.id !== b.id) return json({ error: 'phone' }, 403);
  if (await cache.get('mail:' + b.id)) return json({ ok: true, repeated: true });

  const [us, them] = pairs(b.players);
  const now = Date.now(), at = b.at > now - DAY * 1000 && b.at <= now ? b.at : now;
  const when = miami(at, { weekday: 'long', day: 'numeric', month: 'long' });
  const site = `https://${request.headers.get('host')}`, token = devToken(code, b.id), link = token ? `${site}/?ver=${code}#dev=${token}` : '';
  const owner = `${phone.name || 'sin nombre'} (código ${phoneCode(phone.id)})`, manage = `${site}/telefonos.html#t=${phoneToken(phone.id)}&p=${phone.id}`;
  const text = `Empezó un partido nuevo.\n\n${us}\nvs\n${them}\n\n${when} (hora de Miami)\nTeléfono: ${owner}`
    + (link ? `\n\nVer el marcador en vivo y, si hace falta, terminar el partido a distancia:\n${link}\n\nEl enlace es privado: quien lo tenga puede terminar este partido.\n\nVer o bloquear el teléfono de ${owner}:\n${manage}` : '');
  const html = page(`<p>Empezó un partido nuevo.</p><p style="font-size:20px"><b>${esc(us)}</b><br>vs<br><b>${esc(them)}</b></p><p>${when} (hora de Miami)<br>Teléfono: <b>${esc(owner)}</b></p>`
    + (link ? button(link, 'Ver marcador en vivo') + '<p style="color:#51606E;font-size:14px">Desde ahí también podés terminar el partido a distancia. El enlace es privado: quien lo tenga puede terminar este partido.</p>' + `<p style="font-size:14px"><a href="${manage}">Ver o bloquear el teléfono de ${esc(owner)}</a></p>` : ''));
  const error = await mailOwner(`Pádel: ${us} vs ${them}`, text, html);
  await cache.set('mail:' + b.id, 1, { ttl: 2 * DAY });
  if (error) await queueLate({ id: b.id, at, us, them, link, owner }, error);
  return json({ ok: true, ...(error ? { late: true } : {}) });
}
