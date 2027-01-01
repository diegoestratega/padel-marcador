// Emails al dueño de la app, con un máximo por día.
// Variables en Vercel: AGENTMAIL_API_KEY (secreta), AGENTMAIL_INBOX (desde dónde sale) y NOTIFY_TO (a quién llega).
import { getCache } from '@vercel/functions';

export const MAX_PER_DAY = 40;
const EXTRA = 10;                        // lugar reservado para avisar que hubo avisos fallidos
const LATE_TTL = 7 * 86400, LATE_MAX = 30;
export const esc = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
export function pairs(players = ['', '', '', '']) {
  const p = players.map(n => n.replace(/[\u0000-\u001f\u007f]/g, ' ').trim());
  const pair = (t, name) => [p[t], p[t + 2]].filter(Boolean).join(' y ') || name;
  return [pair(0, 'Nosotros'), pair(1, 'Ellos')];
}
export const miami = (at, opt) => new Date(at).toLocaleString('es-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit', ...opt });
export const button = (link, label) => `<p><a href="${link}" style="display:inline-block;background:#1546C0;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none"><b>${label}</b></a></p>`;
export const page = body => `<div style="font:16px/1.5 sans-serif;color:#0A0F14">${body}</div>`;

// Devuelve null si salió, o { code: 'setup' | 'limit' | 'mail', detail } con el motivo
export async function mailOwner(subject, text, html, max = MAX_PER_DAY) {
  const { AGENTMAIL_API_KEY: key, AGENTMAIL_INBOX: inbox, NOTIFY_TO: to } = process.env;
  if (!key || !inbox || !to) return { code: 'setup', detail: 'Falta configurar el envío de emails en Vercel.' };
  const cache = getCache(), day = 'mails:' + new Date().toISOString().slice(0, 10), count = (await cache.get(day)) || 0;
  if (count >= max) return { code: 'limit', detail: `Se llegó al tope de ${MAX_PER_DAY} emails por día que tiene la app.` };
  let detail = null;
  try {
    const r = await fetch(`https://api.agentmail.to/v0/inboxes/${encodeURIComponent(inbox)}/messages/send`, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: [to], subject, text, html }),
      signal: AbortSignal.timeout(8000)
    });
    if (!r.ok) detail = `El servicio de email (AgentMail) respondió con el error ${r.status}: ${(await r.text().catch(() => '')).slice(0, 200) || 'sin más detalle'}`;
  } catch (e) { detail = e.name === 'TimeoutError' ? 'El servicio de email (AgentMail) no respondió en 8 segundos.' : 'No se pudo conectar con el servicio de email (AgentMail).'; }
  if (detail) { console.error(detail); return { code: 'mail', detail }; }
  await cache.set(day, count + 1, { ttl: 2 * 86400 });
  return null;
}

// Avisos de partido que no salieron: quedan anotados y se mandan todos juntos apenas se pueda.
// Lo intentan los pedidos de cualquier teléfono con un partido abierto y, por las dudas, una vez por día api/late.js.
export async function queueLate(item, error) {
  const cache = getCache(), list = (await cache.get('late')) || [];
  await cache.set('late', [...list, { ...item, failed: Date.now(), detail: error.detail }].slice(-LATE_MAX), { ttl: LATE_TTL });
  if (error.code === 'limit') return flushLate();
  await cache.set('late:wait', 1, { ttl: 120 });
}
export async function flushLate() {
  const cache = getCache(), list = await cache.get('late');
  if (!list?.length || await cache.get('late:wait')) return;
  await cache.set('late:wait', 1, { ttl: 300 });
  const n = list.length, title = n === 1 ? 'Falló un aviso de partido nuevo' : `Fallaron ${n} avisos de partido nuevo`;
  const day = { weekday: 'long', day: 'numeric', month: 'long' };
  const rows = list.map(m => ({ ...m, vs: `${m.us} vs ${m.them}`, start: miami(m.at, day), fail: miami(m.failed, day) }));
  const intro = 'El partido empezó igual, pero el email no salió en su momento. Las horas son de Miami.';
  const text = `${title}.\n${intro}\n\n` + rows.map(m => `${m.vs}\nTeléfono: ${m.owner || 'sin nombre'}\nEmpezó: ${m.start}\nFalló el aviso: ${m.fail}\nMotivo: ${m.detail}${m.link ? `\nVer o terminar, si sigue en curso: ${m.link}` : ''}`).join('\n\n');
  const html = page(`<p style="font-size:20px"><b>${title}</b></p><p>${intro}</p>` + rows.map(m => `<p><b>${esc(m.vs)}</b><br>Teléfono: ${esc(m.owner || 'sin nombre')}<br>Empezó: ${m.start}<br>Falló el aviso: ${m.fail}<br>Motivo: ${esc(m.detail)}</p>${m.link ? button(m.link, 'Ver o terminar, si sigue en curso') : ''}`).join(''));
  if (await mailOwner(title, text, html, MAX_PER_DAY + EXTRA)) return; // se reintenta en 5 minutos
  const ids = new Set(list.map(m => m.id));
  await cache.set('late', ((await cache.get('late')) || []).filter(m => !ids.has(m.id)), { ttl: LATE_TTL });
  await cache.set('late:wait', 1, { ttl: 1800 }); // como mucho uno cada media hora
}
