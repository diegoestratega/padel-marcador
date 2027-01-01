import { compute } from './engine.js';
import { Finder, Holder } from './signs.js';
import { Sender, Viewer, reached } from './link.js';
import { codeFor, cleanCode } from './code.js';

const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('padel.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('padel.' + k, JSON.stringify(v)); } catch {} }
};
const cfg = { players: ['', '', '', ''], start: 'cancha', deuce: 'uno', third: 'full', sides: 'set', dist: '0.03', beep: true, ...store.get('cfg', {}) };
let log = store.get('log', []), state = compute(log, cfg), mode = 'setup';
let remote = null; // marcador que llega de otro teléfono: { log, cfg, names }
const players = () => remote ? remote.players : cfg.players; // jugadores 1 a 4; 1 y 3 juegan juntos, 2 y 4 también
const names = () => remote ? remote.names : pairNames(cfg.players);
const pairNames = p => [0, 1].map(t => {
  const [a, b] = [p[t], p[t + 2]];
  return a && b ? `${a} ${/^h?i(?![ae])/i.test(b) ? 'e' : 'y'} ${b}` : a || b || ['Nosotros', 'Ellos'][t];
});

/* ---------- marcador ---------- */
const setScores = s => [...s.sets.map(x => x.g), ...(s.partial ? [s.partial] : [])];
const result = (w, nm) => w === null ? 'Empate' : (/ [ye] /.test(nm[w]) ? 'Ganaron ' : 'Ganó ') + nm[w];
// Nombres de cada lado, con el que saca resaltado
function who(t, s, nm) {
  $('pick' + t).textContent = 'Saca ' + (players()[t] || nm[t]);
  const pl = players(), on = i => !s.over && s.player === i + 1;
  const named = pl[t] || pl[t + 2];
  const rows = named ? [t, t + 2].map(i => [pl[i] || 'Jugador ' + (i + 1), on(i)]) : [[nm[t], false]];
  if (!named && !s.over && s.server === t) rows.push([s.player, true]);
  const txt = rows.map(([n, saca]) => (saca ? 'Saca ' : '') + n);
  $('who' + t).style.setProperty('--len', Math.max(...txt.map(x => x.length)));
  $('who' + t).replaceChildren(...rows.map(([, saca], k) => {
    const e = document.createElement('span');
    e.textContent = txt[k];
    if (saca) e.className = 'on';
    if (saca || named) e.dataset.swap = '';
    return e;
  }));
}
// Aviso de fin de set: queda en pantalla hasta que empieza el siguiente
function setScreen(s, nm) {
  $('setend').hidden = !s.setEnd;
  if (!s.setEnd) return;
  const x = s.sets.at(-1), w = s.setWinner, n = s.sets.length + 1;
  $('setend').dataset.w = w;
  $('sewho').textContent = 'Set para ' + nm[w];
  $('sescore').textContent = `${x.g[w]}-${x.g[1 - w]}`;
  $('sesets').textContent = (x.tb ? `Tie-break ${x.tb[w]}-${x.tb[1 - w]} · ` : '') + `Sets: ${nm[0]} ${s.won[0]}, ${nm[1]} ${s.won[1]}`;
  $('sechange').textContent = s.change ? '⇄ Cambio de lado' : 'Siguen en el mismo lado';
  $('sechange').classList.toggle('go', s.change);
  $('senote').textContent = s.change ? '' : s.sup ? 'Cambian a los 6 puntos' : 'Cambian después del primer game';
  $('seserve').textContent = 'Saca ' + (players()[s.player - 1] || s.player);
  $('sego').textContent = s.sup ? 'Empezar super tie-break' : 'Empezar set ' + n;
}
function render() {
  state = remote ? compute(remote.log, remote.cfg) : compute(log, cfg);
  const s = state, nm = names();
  [0, 1].forEach(t => {
    who(t, s, nm);
    $('pts' + t).textContent = s.over ? (s.sets.length ? s.won : s.games)[t] : s.golden ? ['GOLDEN', 'POINT'][t] : s.label[t];
    $('games' + t).textContent = s.over || s.sup ? '' : s.games[t];
    $('gl' + t).textContent = s.over ? '' : s.sup ? 'super tie-break' : 'games';
    $('t' + t).classList.toggle('won', s.over && s.lead !== 1 - t);
  });
  $('sets').innerHTML = setScores(s).map(g => `<li><b>${g[0]}</b><b>${g[1]}</b></li>`).join('');
  $('board').classList.toggle('choose', s.waiting);
  $('board').classList.toggle('golden', s.golden && !s.over);
  $('banner').textContent = s.waiting ? '¿Quién saca?' : s.over ? result(s.lead, nm) : s.change ? 'Cambio de lado' : s.tb ? 'Tie-break' : '';
  $('board').classList.toggle('over', s.over);
  closed(s.locked);
  setScreen(s, nm);
  if (!remote) { store.set('log', log); store.set('game', { players: cfg.players, deuce: cfg.deuce, third: cfg.third, sides: cfg.sides }); share(); }
}

// Terminado a distancia: en todos los teléfonos queda el aviso con el resultado de ese momento, sin botones ni cámara
function closed(on) {
  if (on) {
    const s = state, nm = names(), sets = setScores(s);
    if (!sets.length) sets.push([0, 0]);
    $('cres').replaceChildren(...[0, 1].map(t => {
      const tr = document.createElement('tr'), th = document.createElement('th');
      th.scope = 'row'; th.textContent = nm[t];
      tr.append(th, ...sets.map(g => { const td = document.createElement('td'); td.textContent = g[t]; return td; }));
      return tr;
    }));
    $('cpts').textContent = !s.sup && s.pts[0] + s.pts[1] ? `${s.tb ? 'Tie-break' : 'Game en juego'}: ${s.label[0]}-${s.label[1]}` : '';
  }
  document.body.classList.toggle('closed', on);
  if (on && !remote) stopCamera();
}
let toastT;
function toast(txt, ms = 2500, bad = false) {
  $('toast').classList.toggle('bad', bad);
  $('toast').textContent = txt; $('toast').classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), ms);
}
function flash(t) {
  const e = $('t' + t); e.classList.remove('flash'); void e.offsetWidth; e.classList.add('flash');
}
// Partido nuevo: si el saque se decide en la cancha, arranca en "¿Quién saca?"
// Solo arranca si el servidor confirma que lo recibió
let starting = false;
async function begin(keep) {
  if (starting) return;
  starting = true;
  $('ask').close();
  sound();
  const id = randomId(), first = cfg.start === 'cancha' ? [] : [6 + +cfg.start];
  const slow = setTimeout(() => toast('Conectando…', 20000), 600);
  const ok = await reached(packet(id, first));
  clearTimeout(slow); starting = false;
  if (ok === 'phone') { $('toast').classList.remove('on'); access = { state: 'none' }; if (mode !== 'setup') show('setup'); return askAccess(); }
  if (ok !== 'ok') return toast('Sin conexión, necesitás internet', 6000, true);
  $('toast').classList.remove('on');
  if (keep === true) { const g = pending(); if (g) saveMatch(compute([...log, 4], g.cfg), g.names, { u: true }); }
  store.set('match', id); store.set('link', { id, ms: 0 });
  log = first; lastOk = performance.now();
  if (mode === 'board') { holder.reset(); render(); checkLink(); } else show('board');
  matchStarted();
}
function matchStarted() { if (!state.waiting && !state.over) announce(); }
function point(t) {
  if (state.waiting) { log = [6 + t]; render(); flash(t); beep(t + 1); toast('Saca ' + (players()[t] || names()[t]) + '. Empieza el partido', 3500); return matchStarted(); }
  if (state.over) return;
  log.push(t); render(); flash(t); beep(t + 1);
  if (state.over) saveMatch();
}
function undo() {
  if (state.locked) return;
  if (state.ended) { // se había cortado por tiempo: el partido sigue
    store.set('hist', store.get('hist', []).slice(1));
    log.pop(); render(); return toast('El partido sigue');
  }
  const i = log.findLastIndex(x => x < 2);
  if (i < 0) {
    if (cfg.start !== 'cancha' || state.waiting) return toast('No hay puntos para borrar');
    log = []; render(); return beep(3);
  }
  if (state.winner !== null) store.set('hist', store.get('hist', []).slice(1));
  log = log.filter((x, k) => k < i || (k > i && x !== 5)); render(); beep(3); toast('Último punto borrado');
}
// Corta el partido antes del final y lo guarda como está
function finish() {
  if (state.over) return;
  if (!log.some(x => x < 2)) return toast('Todavía no hay puntos');
  log.push(4); render(); saveMatch();
}
// Partido con puntos que quedó sin terminar, con los nombres y las reglas con que se estaba jugando
// (en la pantalla de inicio pueden haber puesto ya los del siguiente)
function pending() {
  const c = { ...cfg, ...store.get('game', {}) }, s = compute(log, c);
  return !s.over && log.some(x => x < 2) ? { cfg: c, names: pairNames(c.players), score: s } : null;
}
function askBegin() {
  const g = pending();
  if (!g) return begin();
  const s = g.score, sets = [...s.sets.map(x => x.g), ...(s.sup ? [] : [s.games])].map(x => x.join('-')).join('  ');
  $('opens').textContent = `${g.names[0]} vs ${g.names[1]} · ${sets}${s.pts[0] + s.pts[1] ? ` · ${s.label.join('-')}` : ''}`;
  $('openbox').showModal();
}
function saveMatch(s = state, n = names(), more) {
  const h = store.get('hist', []);
  h.unshift({ d: Date.now(), n, w: s.lead, t: s.ended, r: s.locked, ...more, s: setScores(s).map(g => g.join('-')).join('  ') || '0-0' });
  store.set('hist', h.slice(0, 50));
}
// Cambia el orden dentro de la pareja que saca (1 por 3, o 2 por 4)
function swapServer() { if (!state.over) { log.push(2 + state.server); render(); } }
// Con la seña, solo al empezar un game
function swapSign() {
  if (state.waiting || state.over) return;
  if (state.pts[0] || state.pts[1]) return toast('El sacador se cambia al empezar el game');
  swapServer(); beep(2, 620); toast('Saca ' + (players()[state.player - 1] || 'el jugador ' + state.player));
}
const ACT = { one: () => point(0), two: () => point(1), five: undo, down: swapSign };

/* ---------- sonido ---------- */
let ac;
function sound() { ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume(); }
function beep(n, hz) {
  if (!cfg.beep || !ac) return;
  ac.resume();
  for (let i = 0; i < n; i++) {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.2;
    o.type = 'square'; o.frequency.value = hz || (n === 3 ? 440 : 1050);
    g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.15);
  }
}
/* ---------- cámara ---------- */
const video = $('video'), holder = new Holder(), finder = new Finder();
const crop = document.createElement('canvas'), cx = crop.getContext('2d');
crop.width = crop.height = 384;
let detector = null, loading = null, stream = null, lastRun = 0;
function camStatus(txt, bad) { $('camtxt').textContent = txt; $('cam').classList.toggle('bad', !!bad); }
async function loadDetector() {
  const { FilesetResolver, HandLandmarker } = await import('./lib/vision_bundle.mjs');
  const files = await FilesetResolver.forVisionTasks('./lib/wasm');
  const make = delegate => HandLandmarker.createFromOptions(files, {
    baseOptions: { modelAssetPath: './lib/hand_landmarker.task', delegate },
    runningMode: 'IMAGE', numHands: 2, minHandDetectionConfidence: 0.4
  });
  try { return await make('GPU'); } catch { return await make('CPU'); }
}
const isClosed = () => mode === 'board' && state.locked;
function stopCamera() { stream?.getTracks().forEach(t => t.stop()); stream = null; }
async function openCamera() {
  if (stream && stream.getVideoTracks()[0].readyState === 'live') return true;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 15 } } });
    if (isClosed()) { stopCamera(); return false; }
    video.srcObject = stream; await video.play(); return true;
  } catch { camStatus('Sin cámara', true); toast('Sin cámara: tocá la pantalla para sumar', 6000); return false; }
}
async function startCamera() {
  camStatus('Cargando');
  if (!await openCamera()) return;
  try { detector = await (loading ||= loadDetector()); camStatus('Listo'); requestAnimationFrame(loop); }
  catch (e) { console.error(e); loading = null; camStatus('Sin señas', true); toast('No cargaron las señas. Tocá la pantalla para sumar', 6000); }
}
let looping = false;
function loop() { if (!looping) { looping = true; tick(); } }
function tick() {
  if (mode === 'setup' || isClosed() || !detector) { looping = false; return; }
  requestAnimationFrame(tick);
  const now = performance.now();
  if (now - lastRun < 66 || video.readyState < 2 || document.hidden) return;
  lastRun = now;
  const W = video.videoWidth, H = video.videoHeight, z = finder.next(W, H);
  let h;
  try {
    cx.fillStyle = '#777'; cx.fillRect(0, 0, 384, 384);
    const k = 384 / z.s;
    cx.drawImage(video, -z.x * k, -z.y * k, W * k, H * k);
    h = finder.read(detector.detect(crop), z, W, H, +cfg.dist);
  } catch (e) { console.error(e); return; }
  onHand(h, holder.update(h.sign, now, h.near));
}
const EMO = { one: '☝🏻', two: '✌🏻', five: '✋🏻', down: '👎🏻' };
function onHand(h, k) {
  $('cam').style.setProperty('--p', k.p);
  $('cam').classList.toggle('seen', h.near);
  $('t0').style.setProperty('--p', mode === 'board' && k.sign === 'one' ? k.p : 0);
  $('t1').style.setProperty('--p', mode === 'board' && k.sign === 'two' ? k.p : 0);
  $('setend').style.setProperty('--p', mode === 'board' && (k.sign === 'one' || k.sign === 'two') ? k.p : 0);
  if (mode === 'test') {
    $('tsign').textContent = h.sign ? EMO[h.sign] : '';
    $('tmsg').textContent = h.sign ? 'La veo' : h.size ? (h.near ? 'Veo la mano, no la seña' : 'Muy lejos para este ajuste') : 'No veo ninguna mano';
    $('tsize').textContent = h.size ? 'Tamaño de la mano: ' + (h.size * 100).toFixed(1) : '';
    if (k.fire) { k.fire === 'down' ? beep(2, 620) : beep({ one: 1, two: 2, five: 3 }[k.fire]); $('tlast').textContent = 'Última seña aceptada: ' + EMO[k.fire]; }
  } else if (k.fire && !blocked && !starting && !$('ask').open && !state.ended && !(state.setEnd && k.fire === 'five')) ACT[k.fire]();
}

/* ---------- segundo teléfono ---------- */
let viewer = null;
const randomId = () => [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, '0')).join('');
const sender = new Sender(ok => { if (mode === 'board' && cfg.share) toast(ok ? 'El otro teléfono está al día' : 'Sin internet: el otro teléfono quedó atrasado', 4000); }, (reply, sent) => {
  connected(sent.id);
  // Orden del dueño de terminar este partido: es definitiva y guarda el resultado de ese momento en el historial.
  // Si el partido ya había terminado en la cancha, queda como estaba.
  if (!reply.end || mode !== 'board' || sent.id !== store.get('match', '') || state.over) return;
  $('ask').close(); $('sharebox').close();
  if (state.waiting) log = [6];
  log.push(8); render();
  if (log.some(x => x < 2)) saveMatch();
});
function myKey() {
  let k = store.get('key', '');
  if (!/^[0-9a-f]{32}$/.test(k)) { k = randomId(); store.set('key', k); }
  return k;
}
function share() {
  if (mode !== 'board') return;
  let id = store.get('match', '');
  if (!id) store.set('match', id = randomId());
  sender.send(packet(id, log));
}
const packet = (id, l) => ({ key: myKey(), pass: access.pass, id, pub: !!cfg.share, log: l.join(''), names: names(), players: cfg.players, first: 0, deuce: cfg.deuce, third: cfg.third, sides: cfg.sides });
setInterval(share, 10000);

/* ---------- internet obligatorio al principio ---------- */
// Los primeros 5 minutos conectados hacen falta para que el dueño pueda terminar el partido a distancia.
// Con más de 1 minuto sin respuesta del servidor el marcador queda en pausa y sigue solo cuando vuelve.
const NEED = 5 * 60000, GRACE = 60000, BEAT = 25000; // BEAT: más separado que esto no cuenta como tiempo conectado
let lastOk = -Infinity, blocked = false;
const linkMs = () => { const l = store.get('link', null); return l && l.id === store.get('match', '') ? l.ms : 0; };
function connected(id) {
  const now = performance.now(), gap = now - lastOk;
  lastOk = now;
  // Cuenta desde que el servidor recibió el aviso de partido nuevo
  if (gap <= BEAT && mode === 'board' && id === store.get('match', '') && store.get('told', '') === id && !store.get('mail', []).some(m => m.id === id) && !state.waiting && !state.over && linkMs() < NEED) store.set('link', { id, ms: linkMs() + gap });
  checkLink();
}
// Al abrir la app o volver a ella hay unos segundos para reconectar, no un minuto entero
function checkSoon() { lastOk = Math.max(lastOk, performance.now() - GRACE + 8000); checkLink(); }
function checkLink() {
  const off = mode === 'board' && !state.over && linkMs() < NEED && performance.now() - lastOk > GRACE;
  if (off === blocked) return;
  blocked = off;
  document.body.classList.toggle('nolink', off);
  holder.reset();
  if (off) { $('ask').close(); $('sharebox').close(); }
}
setInterval(checkLink, 1000);

/* ---------- permiso para llevar el marcador ---------- */
// El dueño aprueba cada teléfono una vez. Acá se guarda la última respuesta; la que vale es la del servidor.
let access = store.get('access', { state: '' }), asking = false; // state: ok, pending, none, no, off
async function askAccess(name) {
  if (asking) return;
  asking = true;
  if (name) $('apide').disabled = true;
  try {
    const r = await fetch('./api/access', { method: 'POST', body: JSON.stringify({ key: myKey(), pass: access.pass, name }), signal: AbortSignal.timeout(15000) });
    const d = r.ok ? await r.json() : { state: 'error' };
    if (d.state !== 'error') { const was = access.state; access = d; store.set('access', d); if (d.state === 'ok' && was && was !== 'ok') toast('Listo, ya podés empezar partidos', 5000); }
    else if (access.state !== 'ok') access = { ...access, state: access.state || 'off' };
    if (d.state === 'error' && name) toast('No se pudo enviar el pedido. Probá de nuevo', 5000, true);
  } catch {
    if (!access.state) access.state = 'off';
    if (name) toast('Sin conexión, necesitás internet', 6000, true);
  }
  asking = false; $('apide').disabled = false;
  showAccess();
}
const ATXT = {
  '': 'Comprobando el permiso de este teléfono',
  none: 'Para llevar el marcador, este teléfono necesita permiso. Escribí tu nombre y pedilo.',
  pending: 'Pedido enviado. Cuando lo aprueben, esta pantalla se habilita sola.',
  no: 'Este teléfono no tiene permiso para llevar el marcador.',
  off: 'Conectate a internet para pedir permiso.'
};
function showAccess() {
  const s = access.state, ok = s === 'ok';
  document.body.classList.toggle('noaccess', !ok);
  $('mine').textContent = ok && access.code ? `Este teléfono: ${access.name} · código ${access.code}` : '';
  if (ok) return;
  $('atxt').textContent = ATXT[s];
  $('acode').hidden = s !== 'pending'; $('acode').textContent = s === 'pending' ? (access.mailed ? 'Tu código: ' : 'El email no salió. Mandale este código a quien administra la app: ') + access.code : '';
  $('aform').hidden = s !== 'none';
}
// Mientras espera, pregunta cada 10 segundos si ya lo aprobaron
setInterval(() => { if (mode === 'setup' && !document.hidden && (access.state === 'pending' || access.state === 'off')) askAccess(); }, 10000);

/* ---------- aviso por email de partido nuevo ---------- */
// Un aviso por partido. Si no hay internet queda pendiente y se manda después.
function announce() {
  const id = store.get('match', '');
  if (!id || store.get('told', '') === id) return;
  store.set('told', id);
  store.set('mail', [...store.get('mail', []), { id, at: Date.now(), players: cfg.players, key: myKey(), pass: access.pass }].slice(-5));
  sendMail(); share();
}
let mailing = false;
async function sendMail() {
  if (mailing) return;
  mailing = true;
  for (const m of store.get('mail', [])) {
    let done = Date.now() - m.at > 86400000;
    if (!done) try {
      const r = await fetch('./api/start', { method: 'POST', body: JSON.stringify(m), signal: AbortSignal.timeout(12000) });
      done = r.ok || (r.status >= 400 && r.status < 500);
    } catch {}
    if (!done) break;
    store.set('mail', store.get('mail', []).filter(x => x.id !== m.id));
  }
  mailing = false;
}
addEventListener('online', sendMail);
setInterval(sendMail, 60000);
async function openShare() {
  cfg.share = true; store.set('cfg', cfg);
  const code = await codeFor(myKey()), url = location.origin + '/?ver=' + code;
  $('mycode').textContent = code;
  $('send').onclick = () => navigator.share ? navigator.share({ title: 'Marcador de pádel', url }).catch(() => {}) : navigator.clipboard.writeText(url).then(() => { $('send').textContent = 'Enlace copiado'; });
  $('sharebox').showModal();
  try {
    const { default: qrcode } = await import('./lib/qr.mjs');
    const q = qrcode(0, 'M'); q.addData(url); q.make();
    $('qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 16, scalable: true });
  } catch (e) { console.error(e); }
}
const VSTAT = { live: 'En vivo', wait: 'Esperando al otro teléfono', late: 'El otro teléfono no responde', off: 'Sin internet', gone: 'Ese partido ya no está en curso' };
let dev = null; // llave del dueño: { code, token, id }
function onRemote(d) {
  const old = remote ? remote.log.length : -1;
  remote = { log: [...d.log].map(Number), cfg: d, names: d.names, players: d.players || ['', '', '', ''] };
  if (dev) dev.id = d.dev ? d.id : null;
  render();
  document.body.classList.toggle('dev', !!dev?.id && !state.over);
  if (state.over && $('killbox').open) { $('killbox').close(); toast('Partido terminado', 5000); }
  if (old >= 0 && remote.log.length === old + 1 && remote.log[old] < 2) flash(remote.log[old]);
}
async function killMatch() {
  const mine = dev;
  killText('Terminando…', 'Esperando la respuesta del teléfono de la cancha. Puede tardar hasta 25 segundos.');
  $('killyes').hidden = true;
  let r = null;
  try {
    const a = await fetch('./api/end', { method: 'POST', body: JSON.stringify(dev), signal: AbortSignal.timeout(45000) });
    r = a.ok || a.status === 410 ? await a.json() : {};
  } catch {}
  if (dev !== mine || state.over) return;
  if (r?.done || r?.error) return $('killbox').close();
  $('killyes').hidden = false; $('killyes').textContent = 'Reintentar';
  if (r?.done === false) killText('No se pudo terminar', `El teléfono de la cancha no respondió: está sin internet o con la app cerrada. Última conexión: ${new Date(r.seen).toLocaleTimeString('es', { hour: 'numeric', minute: '2-digit' })}. Si vuelve a conectarse con este partido abierto, termina solo.`);
  else killText('No se pudo confirmar', r ? 'El servidor no pudo enviar la orden. Probá de nuevo.' : 'Este teléfono, el tuyo, se quedó sin conexión. Revisá tu internet y probá de nuevo.');
  if (!$('killbox').open) $('killbox').showModal();
}
function killText(title, text) { $('killh').textContent = title; $('killp').textContent = text; }
function askKill() {
  killText('¿Terminar este partido?', 'Se corta en el teléfono de la cancha con el resultado de ese momento, que queda en su historial. No se puede deshacer.');
  $('killyes').hidden = false; $('killyes').textContent = 'Terminar partido';
  $('killbox').showModal();
}
function startView(code, token) {
  code = cleanCode(code);
  if (code.length !== 6) return toast('El código tiene 6 letras o números');
  dev = token ? { code, token, id: null } : null;
  if (!dev) store.set('ver', code);
  remote = { log: [], cfg, names: ['Nosotros', 'Ellos'], players: ['', '', '', ''] };
  show('view');
  viewer = new Viewer(code, token, onRemote, st => { $('vstat').textContent = VSTAT[st]; $('vstat').dataset.st = st;
    if (st === 'gone') { document.body.classList.remove('dev'); $('killbox').close(); } });
}

/* ---------- pantalla siempre encendida ---------- */
let lock = null, warned = false;
async function keepAwake() {
  if (mode === 'setup' || document.hidden || (lock && !lock.released)) return;
  try { lock = await navigator.wakeLock.request('screen'); } catch { if (!warned) toast('Subí el tiempo de apagado de pantalla en Ajustes del teléfono', 7000); warned = true; }
}
setInterval(keepAwake, 15000); // si el teléfono suelta el bloqueo, se vuelve a pedir
function full() { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {}); }
document.addEventListener('visibilitychange', () => { if (document.hidden || mode === 'setup') return; keepAwake(); if (mode === 'board') { checkSoon(); share(); } if (mode !== 'view' && !isClosed()) openCamera(); });

/* ---------- pantallas ---------- */
function show(m) {
  mode = m; document.body.dataset.mode = m; holder.reset();
  if (m === 'setup') { $('ask').close(); $('killbox').close(); document.body.classList.remove('dev'); if (dev) { dev = null; history.replaceState(null, '', './'); } sender.stop(); viewer?.stop(); viewer = null; remote = null; closed(false); stopCamera(); lock?.release?.(); lock = null; checkLink(); fillSetup(); return; }
  if (m === 'view') { $('vstat').textContent = 'Conectando'; $('vstat').dataset.st = 'wait'; full(); keepAwake(); render(); return; }
  $(m === 'test' ? 'testbox' : 'cam').prepend(video);
  sound();
  full(); keepAwake(); startCamera(); if (m === 'board') { render(); checkSoon(); }
}
function fillSetup() {
  for (const k of ['start', 'deuce', 'third', 'sides', 'dist']) $(k).value = cfg[k];
  [0, 1, 2, 3].forEach(i => { $('p' + i).value = cfg.players[i]; });
  $('beep').checked = cfg.beep; $('vercode').value = store.get('ver', '');
  [0, 1].forEach(i => $('start').options[i + 1].text = cfg.players[i] || ['Nosotros', 'Ellos'][i]);
  state = compute(log, cfg);
  const open = log.length && !state.over;
  $('resume').hidden = !open;
  $('resume').textContent = `Seguir partido (${[...state.sets.map(x => x.g.join('-')), state.games.join('-')].join(', ')})`;
  $('go').className = open ? 'btn' : 'btn main';
  $('hist').innerHTML = '';
  for (const h of store.get('hist', []).slice(0, 10)) {
    const li = document.createElement('li'), txt = document.createElement('span'), x = document.createElement('button');
    txt.textContent = `${new Date(h.d).toLocaleDateString('es', { day: 'numeric', month: 'short' })} · ${h.r || h.u ? result(h.w, h.n).replace('Ganaron', 'Iban ganando').replace('Ganó', 'Iba ganando') : result(h.w, h.n)} · ${h.s}${h.u ? ' (sin terminar)' : h.r ? ' (terminado a distancia)' : h.t ? ' (por tiempo)' : ''}`;
    x.className = 'del'; x.textContent = '×'; x.setAttribute('aria-label', 'Borrar este partido');
    x.onclick = () => { // el primer toque pregunta, el segundo borra
      if (x.classList.contains('sure')) { store.set('hist', store.get('hist', []).filter(m => m.d !== h.d)); fillSetup(); return; }
      x.classList.add('sure'); x.textContent = 'Borrar'; x.setAttribute('aria-label', 'Confirmar: borrar este partido');
      setTimeout(() => { x.classList.remove('sure'); x.textContent = '×'; x.setAttribute('aria-label', 'Borrar este partido'); }, 4000);
    };
    li.append(txt, x); $('hist').append(li);
  }
  $('histbox').hidden = !$('hist').children.length;
}
$('form').addEventListener('change', () => {
  cfg.players = [0, 1, 2, 3].map(i => $('p' + i).value.trim().replace(/\s+/g, ' ').slice(0, 12));
  for (const k of ['start', 'deuce', 'third', 'sides', 'dist']) cfg[k] = $(k).value;
  cfg.beep = $('beep').checked;
  store.set('cfg', cfg); fillSetup();
});
$('form').addEventListener('submit', e => e.preventDefault());
$('go').onclick = askBegin; $('again').onclick = $('yes').onclick = () => begin();
$('openno').onclick = () => $('openbox').close();
$('opengo').onclick = () => { $('openbox').close(); Object.assign(cfg, store.get('game', {})); store.set('cfg', cfg); show('board'); };
$('opensave').onclick = () => { $('openbox').close(); begin(true); };
$('opendel').onclick = () => { $('openbox').close(); begin(); };
$('nomenu').onclick = () => show('setup');
$('aform').onsubmit = e => { e.preventDefault(); const n = $('aname').value.trim().replace(/\s+/g, ' ').slice(0, 20); n ? askAccess(n) : $('aname').focus(); };
$('resume').onclick = () => show('board');
$('test').onclick = () => show('test');
$('tback').onclick = $('menu').onclick = () => show('setup');
$('share').onclick = openShare; $('sclose').onclick = () => $('sharebox').close();
$('unshare').onclick = () => { cfg.share = false; store.set('cfg', cfg); $('sharebox').close(); toast('Ya no se comparte'); };
$('verform').onsubmit = e => { e.preventDefault(); startView($('vercode').value); };
$('kill').onclick = $('kill2').onclick = askKill;
$('killno').onclick = () => $('killbox').close(); $('killyes').onclick = killMatch;
$('undo').onclick = $('seundo').onclick = undo;
$('sego').onclick = () => { log.push(5); render(); };
$('seend').onclick = () => $('ask').showModal();
$('seserve').onclick = () => { if (mode === 'board') swapServer(); };
$('end').onclick = () => state.over ? toast('El partido ya terminó') : $('ask').showModal();
$('no').onclick = () => $('ask').close();
$('finish').onclick = () => { $('ask').close(); finish(); };
[0, 1].forEach(t => $('t' + t).onclick = e => { full(); keepAwake(); if (mode === 'view') return; e.target.closest('[data-swap]') && state.server === t ? swapServer() : point(t); });
addEventListener('keydown', e => {
  if (mode !== 'board' || blocked || starting || e.repeat || $('ask').open) return;
  const f = { ArrowLeft: 'one', PageUp: 'one', 1: 'one', ArrowRight: 'two', PageDown: 'two', 2: 'two', ArrowDown: 'five', Backspace: 'five', 5: 'five', ArrowUp: 'down' }[e.key];
  if (f) { e.preventDefault(); ACT[f](); }
});
show('setup');
showAccess(); askAccess();
sendMail();
const ver = new URLSearchParams(location.search).get('ver');
const devKey = location.hash.match(/^#dev=([0-9a-f]{32})$/)?.[1];
if (ver) { if (!devKey) history.replaceState(null, '', './'); startView(ver, devKey); if (document.fullscreenEnabled) toast('Tocá la pantalla para verla completa', 5000); }
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
