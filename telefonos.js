// Página del dueño. La llave viene en el enlace del email, después del #, y no viaja en la dirección al servidor.
const $ = id => document.getElementById(id);
const h = new URLSearchParams(location.hash.slice(1));
const only = h.get('p') || '', name = (h.get('n') || '').slice(0, 20);
// La llave general queda guardada en este teléfono, para entrar después sin buscar el email
const KEY = 'padel.owner', saved = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
const token = h.get('t') || (only ? '' : saved());
const call = (opt = {}) => fetch('./api/phones' + (only ? '?p=' + encodeURIComponent(only) : ''), { cache: 'no-store', signal: AbortSignal.timeout(15000), ...opt, headers: { 'x-owner': token } });
const GROUPS = [['pending', 'Esperando tu respuesta'], ['ok', 'Aprobados'], ['no', 'Sin permiso']];
const day = at => new Date(at).toLocaleString('es', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
const WORD = { pending: 'Pedido el', ok: 'Aprobado el', no: 'Bloqueado el' };

let busy = false;
async function load(note) {
  let d;
  if (!token) return say('Abrí esta página desde el enlace "Ver todos los teléfonos" del email.');
  try {
    const r = await call();
    if (r.status === 403) return say('Este enlace no es válido. Abrilo de nuevo desde el email.');
    if (!r.ok) throw 0;
    d = await r.json();
  } catch { return say('No se pudo cargar la lista. Revisá tu internet y volvé a abrir el enlace.'); }
  if (d.owner) { try { localStorage.setItem(KEY, token); } catch {} }
  $('all').hidden = d.owner || !saved();
  // Un pedido viejo puede haberse olvidado: el enlace igual alcanza para aprobarlo
  if (only && !d.phones.length) d.phones = [{ id: only, name: name || 'Sin nombre', state: 'pending' }];
  showLive(d.phones);
  say(note || (d.phones.length ? '' : 'Todavía no hay teléfonos ni pedidos.'));
  $('lists').replaceChildren(...GROUPS.flatMap(([state, title]) => {
    const set = d.phones.filter(p => p.state === state).sort((a, b) => b.at - a.at);
    return set.length ? [el('h2', title), el('ul', '', set.map(row))] : [];
  }));
}
// Partidos en juego: se actualizan solos cada minuto y al volver a la página
function showLive(phones) {
  const on = phones.filter(p => p.live).sort((a, b) => a.live.age - b.live.age);
  $('live').replaceChildren(el('h2', on.length ? 'En juego ahora' : 'Ningún partido en juego'), el('ul', '', on.map(p => {
    const m = p.live, score = el('div', `${m.sets} · ${m.points}`), go = el('a', 'Ver o terminar'), acts = el('div', '', [go]);
    score.className = 'score'; go.className = 'go'; go.href = m.link; acts.className = 'acts';
    const min = Math.round(m.age / 60000), off = m.age > 60000;
    const sign = el('small', off ? `Sin señal hace ${min < 60 ? min + ' min' : Math.floor(min / 60) + ' h ' + min % 60 + ' min'}: puede estar sin internet o con la app cerrada` : 'En vivo');
    if (off) sign.className = 'off';
    return el('li', '', [el('b', m.names.join(' vs ')), score, el('small', `Teléfono: ${p.name} · código ${p.code}`), sign, acts]);
  })));
}
async function refresh() {
  if (document.hidden || busy || !token) return;
  try { const r = await call(); if (r.ok && !busy) showLive((await r.json()).phones); } catch {}
}
setInterval(refresh, 60000);
document.addEventListener('visibilitychange', refresh);
addEventListener('pageshow', e => { if (e.persisted) refresh(); });
$('all').firstElementChild.onclick = e => { e.preventDefault(); location.href = location.pathname; };
function el(tag, text, kids = []) { const e = document.createElement(tag); e.textContent = text; e.append(...kids); return e; }
function row(p) {
  const info = [p.code && 'Código ' + p.code, p.device, p.at && `${WORD[p.state]} ${day(p.at)}`].filter(Boolean).join(' · ');
  const acts = el('div', '', p.state === 'pending' ? [act(p, 'ok', 'Aprobar', true), act(p, 'no', 'Rechazar')] : p.state === 'ok' ? [act(p, 'no', 'Bloquear', false, true)] : [act(p, 'ok', 'Aprobar')]);
  acts.className = 'acts';
  return el('li', '', [el('b', p.name), el('small', info), acts]);
}
function act(p, state, label, main, ask) {
  const b = el('button', label);
  if (main) b.className = 'main';
  b.onclick = async () => {
    if (ask && !b.classList.contains('sure')) { // el primer toque pregunta, el segundo bloquea
      b.classList.add('sure'); b.textContent = 'Tocá de nuevo para bloquear';
      setTimeout(() => { b.classList.remove('sure'); b.textContent = label; }, 4000);
      return;
    }
    document.querySelectorAll('button').forEach(x => { x.disabled = true; });
    say('Guardando'); busy = true;
    let ok = false;
    try { ok = (await call({ method: 'POST', body: JSON.stringify({ id: p.id, state, name: p.name }) })).ok; } catch {}
    busy = false;
    load(ok ? (state === 'ok' ? `${p.name} ya puede llevar el marcador.` : `${p.name} no puede empezar partidos.`) : 'No se pudo guardar. Probá de nuevo.');
  };
  return b;
}
function say(t) { $('msg').textContent = t; }
load();
addEventListener('hashchange', () => location.reload());
