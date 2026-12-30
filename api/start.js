// Avisa por email al dueño de la app cuando empieza un partido.
// Variables en Vercel: AGENTMAIL_API_KEY (secreta), AGENTMAIL_INBOX (desde dónde sale) y NOTIFY_TO (a quién llega).
import { getCache } from '@vercel/functions';
import { codeFor } from '../code.js';
import { devToken, sameSite } from './_token.js';

const DAY = 86400, MAX_PER_DAY = 40;
const json = (body, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(request) {
  const { AGENTMAIL_API_KEY: key, AGENTMAIL_INBOX: inbox, NOTIFY_TO: to } = process.env;
  if (!sameSite(request)) return json({ error: 'origin' }, 403);
  const text = await request.text();
  if (text.length > 1000) return json({ error: 'size' }, 413);
  let b;
  try { b = JSON.parse(text); } catch { return json({ error: 'json' }, 400); }
  const ok = b && /^[0-9a-f]{32}$/.test(b.id) && Number.isFinite(b.at) && Array.isArray(b.players) && b.players.length === 4
    && b.players.every(n => typeof n === 'string' && n.length <= 12)
    && (b.key === undefined || /^[0-9a-f]{32}$/.test(b.key));
  if (!ok) return json({ error: 'data' }, 400);
  if (!key || !inbox || !to) return json({ error: 'setup' }, 503);

  const cache = getCache(), day = 'mails:' + new Date().toISOString().slice(0, 10);
  if (await cache.get('mail:' + b.id)) return json({ ok: true, repeated: true });
  const count = (await cache.get(day)) || 0;
  if (count >= MAX_PER_DAY) return json({ error: 'limit' }, 429);

  const p = b.players.map(n => n.replace(/[\u0000-\u001f\u007f]/g, ' ').trim());
  const pair = (t, name) => [p[t], p[t + 2]].filter(Boolean).join(' y ') || name;
  const [us, them] = [pair(0, 'Nosotros'), pair(1, 'Ellos')];
  const now = Date.now(), at = b.at > now - DAY * 1000 && b.at <= now ? b.at : now;
  const when = new Date(at).toLocaleString('es-US', { timeZone: 'America/New_York', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
  let link = '';
  if (b.key) { const code = await codeFor(b.key); link = `https://${request.headers.get('host')}/?ver=${code}#dev=${devToken(code, b.id)}`; }
  const esc = t => t.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
  const text2 = `Empezó un partido nuevo.\n\n${us}\nvs\n${them}\n\n${when} (hora de Miami)`
    + (link ? `\n\nVer el marcador en vivo y, si hace falta, terminar el partido a distancia:\n${link}\n\nEl enlace es privado: quien lo tenga puede terminar este partido.` : '');
  const html = `<div style="font:16px/1.5 sans-serif;color:#0A0F14"><p>Empezó un partido nuevo.</p><p style="font-size:20px"><b>${esc(us)}</b><br>vs<br><b>${esc(them)}</b></p><p>${when} (hora de Miami)</p>`
    + (link ? `<p><a href="${link}" style="display:inline-block;background:#1546C0;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none"><b>Ver marcador en vivo</b></a></p><p style="color:#51606E;font-size:14px">Desde ahí también podés terminar el partido a distancia. El enlace es privado: quien lo tenga puede terminar este partido.</p>` : '') + '</div>';
  const r = await fetch(`https://api.agentmail.to/v0/inboxes/${encodeURIComponent(inbox)}/messages/send`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ to: [to], subject: `Pádel: ${us} vs ${them}`, text: text2, html }),
    signal: AbortSignal.timeout(8000)
  }).catch(e => ({ ok: false, status: String(e) }));
  if (!r.ok) { console.error('AgentMail', r.status); return json({ error: 'mail' }, 502); }
  await cache.set('mail:' + b.id, 1, { ttl: 2 * DAY });
  await cache.set(day, count + 1, { ttl: 2 * DAY });
  return json({ ok: true });
}
