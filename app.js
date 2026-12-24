import { compute, phrase } from './engine.js';
import { Finder, Holder } from './signs.js';

const $ = id => document.getElementById(id);
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem('padel.' + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem('padel.' + k, JSON.stringify(v)); } catch {} }
};
const cfg = { n0: 'Nosotros', n1: 'Ellos', first: 0, deuce: 'uno', third: 'full', dist: '0.03', beep: true, listen: false, ...store.get('cfg', {}) };
let log = store.get('log', []), state = compute(log, cfg), mode = 'setup';
const names = () => [cfg.n0 || 'Nosotros', cfg.n1 || 'Ellos'];

/* ---------- marcador ---------- */
function render() {
  state = compute(log, cfg);
  const s = state, nm = names();
  [0, 1].forEach(t => {
    $('name' + t).textContent = nm[t];
    $('pts' + t).textContent = s.winner === null ? s.label[t] : s.won[t];
    $('games' + t).textContent = s.winner !== null ? '' : s.sup ? '' : s.games[t];
    $('gl' + t).textContent = s.winner !== null ? 'sets' : s.sup ? 'super tie-break' : 'games';
    $('serve' + t).textContent = s.winner === null && s.server === t ? (s.golden ? 'Saca · elige el resto' : 'Saca · ' + s.side) : '';
    $('t' + t).classList.toggle('serving', s.winner === null && s.server === t);
    $('t' + t).classList.toggle('won', s.winner === t);
  });
  $('sets').innerHTML = s.sets.map(x => `<li><b>${x.g[0]}</b><b>${x.g[1]}</b></li>`).join('');
  $('banner').textContent = s.winner !== null ? 'Ganó ' + nm[s.winner] : s.golden ? 'Punto de oro' : s.change ? 'Cambio de lado' : s.tb ? 'Tie-break' : '';
  $('board').classList.toggle('over', s.winner !== null);
  store.set('log', log);
}

let toastT;
function toast(txt, ms = 2500) {
  $('toast').textContent = txt; $('toast').classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), ms);
}
function flash(t) {
  const e = $('t' + t); e.classList.remove('flash'); void e.offsetWidth; e.classList.add('flash');
}
function point(t) {
  if (state.winner !== null) return;
  log.push(t); render(); flash(t); beep(t + 1);
  if (state.winner !== null) saveMatch();
}
function undo() {
  if (!log.length) return toast('No hay puntos para borrar');
  if (state.winner !== null) store.set('hist', store.get('hist', []).slice(1));
  log.pop(); render(); beep(3); toast('Último punto borrado');
}
function saveMatch() {
  const h = store.get('hist', []);
  h.unshift({ d: Date.now(), n: names(), w: state.winner, s: state.sets.map(x => x.g.join('-')).join('  ') });
  store.set('hist', h.slice(0, 50));
}
const ACT = { one: () => point(0), five: () => point(1), down: undo, two: say };

/* ---------- sonido y voz ---------- */
let ac;
function beep(n) {
  if (!cfg.beep || !ac) return;
  ac.resume();
  for (let i = 0; i < n; i++) {
    const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + i * 0.2;
    o.type = 'square'; o.frequency.value = n === 3 ? 440 : 1050;
    g.gain.setValueAtTime(0.35, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    o.connect(g).connect(ac.destination); o.start(t); o.stop(t + 0.15);
  }
}
function speak(txt) {
  if (!window.speechSynthesis) return toast(txt, 6000);
  const vs = speechSynthesis.getVoices().map(v => [v, v.lang.replace('_', '-')]);
  const v = ['es-AR', 'es-US', 'es-419', 'es-MX', 'es-ES', 'es'].map(l => vs.find(x => x[1].startsWith(l))).find(Boolean);
  const u = new SpeechSynthesisUtterance(txt);
  u.lang = v ? v[1] : 'es-US'; if (v) u.voice = v[0];
  u.rate = 0.95; u.volume = 1;
  speaking = true; stopListen();
  u.onend = u.onerror = () => { speaking = false; startListen(); };
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}
function say() { const t = phrase(state, names()); toast(t, 5000); speak(t); }

/* ---------- escuchar "¿cómo vamos?" (experimental) ---------- */
let rec = null, speaking = false;
const ASK = /c[oó]mo (vamos|va|van|estamos|est[aá])|cu[aá]nto (vamos|va|van|estamos)|marcador|puntaje|resultado/i;
function startListen() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!cfg.listen || mode !== 'board' || speaking || rec || !SR) return;
  rec = new SR(); rec.lang = 'es-US'; rec.continuous = true; rec.interimResults = true;
  let done = false;
  rec.onresult = e => {
    const t = [...e.results].slice(e.resultIndex).map(r => r[0].transcript).join(' ');
    if (!done && ASK.test(t)) { done = true; say(); }
  };
  rec.onerror = e => { if (e.error === 'not-allowed') { cfg.listen = false; toast('Sin permiso de micrófono'); } };
  rec.onend = () => { rec = null; setTimeout(startListen, 600); };
  try { rec.start(); } catch { rec = null; }
}
function stopListen() { if (rec) { const r = rec; rec = null; r.onend = r.onresult = null; try { r.abort(); } catch {} } }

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
async function openCamera() {
  if (stream && stream.getVideoTracks()[0].readyState === 'live') return true;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 15 } } });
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
  if (mode === 'setup' || !detector) { looping = false; return; }
  requestAnimationFrame(tick);
  const now = performance.now();
  if (now - lastRun < 100 || video.readyState < 2 || document.hidden) return;
  lastRun = now;
  const W = video.videoWidth, H = video.videoHeight, z = finder.next(W, H);
  let h;
  try {
    cx.fillStyle = '#777'; cx.fillRect(0, 0, 384, 384);
    const k = 384 / z.s;
    cx.drawImage(video, -z.x * k, -z.y * k, W * k, H * k);
    h = finder.read(detector.detect(crop), z, W, H, +cfg.dist);
  } catch (e) { console.error(e); return; }
  onHand(h, holder.update(h.sign, now));
}
const EMO = { one: '☝🏻', five: '✋🏻', two: '✌🏻', down: '👎🏻' };
function onHand(h, k) {
  $('cam').style.setProperty('--p', k.p);
  $('cam').classList.toggle('seen', h.near);
  $('t0').style.setProperty('--p', mode === 'board' && k.sign === 'one' ? k.p : 0);
  $('t1').style.setProperty('--p', mode === 'board' && k.sign === 'five' ? k.p : 0);
  if (mode === 'test') {
    $('tsign').textContent = h.sign ? EMO[h.sign] : '';
    $('tmsg').textContent = h.sign ? 'La veo' : h.size ? (h.near ? 'Veo la mano, no la seña' : 'Muy lejos para este ajuste') : 'No veo ninguna mano';
    $('tsize').textContent = h.size ? 'Tamaño de la mano: ' + (h.size * 100).toFixed(1) : '';
    if (k.fire) { beep({ one: 1, five: 2, down: 3, two: 1 }[k.fire]); $('tlast').textContent = 'Última seña aceptada: ' + EMO[k.fire]; if (k.fire === 'two') speak('Te veo bien. Así va a sonar el marcador.'); }
  } else if (k.fire) ACT[k.fire]();
}

/* ---------- pantalla siempre encendida ---------- */
let lock = null;
async function keepAwake() {
  if (mode === 'setup' || document.hidden || (lock && !lock.released)) return;
  try { lock = await navigator.wakeLock.request('screen'); } catch { toast('Subí el tiempo de apagado de pantalla en Ajustes del teléfono', 7000); }
}
function full() { if (!document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {}); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && mode !== 'setup') { keepAwake(); openCamera(); } });

/* ---------- pantallas ---------- */
function show(m) {
  mode = m; document.body.dataset.mode = m; holder.reset();
  if (m === 'setup') { stopListen(); stream?.getTracks().forEach(t => t.stop()); stream = null; lock?.release?.(); lock = null; fillSetup(); return; }
  $(m === 'test' ? 'testbox' : 'cam').prepend(video);
  ac ||= new (window.AudioContext || window.webkitAudioContext)(); ac.resume();
  full(); keepAwake(); startCamera(); if (m === 'board') { render(); startListen(); }
}
function fillSetup() {
  for (const k of ['n0', 'n1', 'first', 'deuce', 'third', 'dist']) $(k).value = cfg[k];
  $('beep').checked = cfg.beep; $('listen').checked = cfg.listen;
  $('first').options[0].text = names()[0]; $('first').options[1].text = names()[1];
  state = compute(log, cfg);
  const open = log.length && state.winner === null;
  $('resume').hidden = !open;
  $('resume').textContent = `Seguir partido (${[...state.sets.map(x => x.g.join('-')), state.games.join('-')].join(', ')})`;
  $('start').className = open ? 'btn' : 'btn main';
  $('hist').innerHTML = '';
  for (const h of store.get('hist', []).slice(0, 10)) {
    const li = document.createElement('li');
    li.textContent = `${new Date(h.d).toLocaleDateString('es', { day: 'numeric', month: 'short' })} · Ganó ${h.n[h.w]} · ${h.s}`;
    $('hist').append(li);
  }
  $('histbox').hidden = !$('hist').children.length;
}
$('form').addEventListener('change', () => {
  for (const k of ['n0', 'n1']) cfg[k] = $(k).value.trim().slice(0, 14);
  for (const k of ['deuce', 'third', 'dist']) cfg[k] = $(k).value;
  cfg.first = +$('first').value; cfg.beep = $('beep').checked; cfg.listen = $('listen').checked;
  store.set('cfg', cfg); fillSetup();
});
$('form').addEventListener('submit', e => e.preventDefault());
$('start').onclick = () => { log = []; show('board'); };
$('resume').onclick = () => show('board');
$('test').onclick = () => show('test');
$('tback').onclick = $('menu').onclick = () => show('setup');
$('undo').onclick = undo; $('say').onclick = say;
$('again').onclick = () => { log = []; render(); };
[0, 1].forEach(t => $('t' + t).onclick = () => { full(); point(t); });
addEventListener('keydown', e => {
  if (mode !== 'board' || e.repeat) return;
  const f = { ArrowLeft: 'one', PageUp: 'one', 1: 'one', ArrowRight: 'five', PageDown: 'five', 5: 'five', ArrowDown: 'down', Backspace: 'down', ArrowUp: 'two' }[e.key];
  if (f) { e.preventDefault(); ACT[f](); }
});
window.speechSynthesis?.getVoices();
show('setup');
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
