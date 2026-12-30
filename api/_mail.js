// Emails al dueño de la app, con un máximo por día.
// Variables en Vercel: AGENTMAIL_API_KEY (secreta), AGENTMAIL_INBOX (desde dónde sale) y NOTIFY_TO (a quién llega).
import { getCache } from '@vercel/functions';

const MAX_PER_DAY = 40;
export const esc = t => t.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
export function pairs(players = ['', '', '', '']) {
  const p = players.map(n => n.replace(/[\u0000-\u001f\u007f]/g, ' ').trim());
  const pair = (t, name) => [p[t], p[t + 2]].filter(Boolean).join(' y ') || name;
  return [pair(0, 'Nosotros'), pair(1, 'Ellos')];
}
export const miami = (at, opt) => new Date(at).toLocaleString('es-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit', ...opt });
export const button = (link, label) => `<p><a href="${link}" style="display:inline-block;background:#1546C0;color:#fff;padding:12px 20px;border-radius:8px;text-decoration:none"><b>${label}</b></a></p>`;
export const page = body => `<div style="font:16px/1.5 sans-serif;color:#0A0F14">${body}</div>`;

// Devuelve null si salió, o el motivo: 'setup', 'limit' o 'mail'
export async function mailOwner(subject, text, html) {
  const { AGENTMAIL_API_KEY: key, AGENTMAIL_INBOX: inbox, NOTIFY_TO: to } = process.env;
  if (!key || !inbox || !to) return 'setup';
  const cache = getCache(), day = 'mails:' + new Date().toISOString().slice(0, 10), count = (await cache.get(day)) || 0;
  if (count >= MAX_PER_DAY) return 'limit';
  const r = await fetch(`https://api.agentmail.to/v0/inboxes/${encodeURIComponent(inbox)}/messages/send`, {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ to: [to], subject, text, html }),
    signal: AbortSignal.timeout(8000)
  }).catch(e => ({ ok: false, status: String(e) }));
  if (!r.ok) { console.error('AgentMail', r.status); return 'mail'; }
  await cache.set(day, count + 1, { ttl: 2 * 86400 });
  return null;
}
