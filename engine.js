// Reglas del marcador. El partido es una lista: 0 = punto de nosotros, 1 = punto de ellos,
// 2 = nosotros invierte su orden de saque, 3 = ellos invierte su orden de saque, 4 = fin por tiempo,
// 5 = empezó el set nuevo (cierra el aviso de fin de set), 6 = empieza sacando nosotros, 7 = empieza sacando ellos,
// 8 = terminado a distancia por el dueño: no se puede deshacer.
// Jugadores: 1 y 3 son nosotros, 2 y 4 son ellos. El orden de saque es 1, 2, 3, 4 si empieza nosotros
// y 2, 1, 4, 3 si empieza ellos, y sigue de un set al otro.
export const DEUCE = { uno: 1, oro: 0, star: 2, clasico: Infinity };
// Cambio de lado: 'set' = solo al terminar cada set, 'ambos' = games impares y siempre al terminar el set,
// 'regla' = reglamento (al terminar el set solo cambia si la suma de games es impar)
const P = ['0', '15', '30', '40'];

export function compute(log, cfg) {
  const s = { sets: [], won: [0, 0], games: [0, 0], pts: [0, 0], tb: false, sup: false, total: 0, winner: null, change: false, flip: [0, 0], ended: false, locked: false, setEnd: false };
  for (const w of log) if (w === 4 || w === 8) { s.ended = s.winner === null; s.locked ||= w === 8; } else if (w === 5) s.setEnd = false; else if (w >= 6) continue; else if (w > 1) s.flip[w - 2] ^= 1; else add(s, w, cfg);
  const n = s.pts[0] + s.pts[1];
  const start = log.find(w => w === 6 || w === 7), first = start === undefined ? cfg.first || 0 : start - 6;
  s.waiting = start === undefined && !log.some(w => w < 2); // falta definir quién saca
  const turn = s.total + (s.tb ? Math.floor((n + 1) / 2) : 0);
  s.server = (first + turn) % 2;
  s.player = s.server + 1 + 2 * ((turn >> 1) % 2 ^ (first >> 1) ^ s.flip[s.server]);
  s.golden = isGolden(s, cfg);
  s.label = labels(s);
  s.over = s.ended || s.winner !== null;
  if (s.over) s.setEnd = false;
  s.lead = s.winner ?? leader(s);
  s.partial = s.ended && (s.sup ? n > 0 : s.games[0] + s.games[1] > 0) ? (s.sup ? [...s.pts] : [...s.games]) : null;
  return s;
}

// Quién va arriba si se corta el partido: por sets, después por games, después por puntos del tie-break.
// El game a medio jugar no cuenta. null = empate.
function leader(s) {
  for (const [a, b] of [s.won, s.games, s.tb ? s.pts : [0, 0]]) if (a !== b) return a > b ? 0 : 1;
  return null;
}

function isGolden(s, cfg) {
  const [a, b] = s.pts;
  return !s.tb && a === b && a >= 3 && a - 2 > DEUCE[cfg.deuce];
}

function add(s, w, cfg) {
  if (s.winner !== null || s.ended) return;
  const l = 1 - w, golden = isGolden(s, cfg);
  s.change = s.setEnd = false;
  s.pts[w]++;
  const a = s.pts[w], b = s.pts[l];
  if (s.tb) {
    if (a >= (s.sup ? 10 : 7) && a - b >= 2) return winGame(s, w, cfg);
    if ((a + b) % 6 === 0) s.change = (cfg.sides || 'set') !== 'set';
  } else if (golden || (a >= 4 && a - b >= 2)) winGame(s, w, cfg);
}

function winGame(s, w, cfg) {
  const wasTb = s.tb, tb = wasTb ? [...s.pts] : null, sup = s.sup;
  s.games[w]++;
  s.total++;
  s.pts = [0, 0];
  const g = s.games, sum = g[0] + g[1];
  s.change = (cfg.sides || 'set') !== 'set' && sum % 2 === 1;
  if (wasTb || (g[w] >= 6 && g[w] - g[1 - w] >= 2)) {
    s.sets.push({ g: sup ? tb : [...g], tb: sup ? null : tb });
    s.won[w]++;
    s.setEnd = true;
    if (cfg.sides !== 'regla') s.change = true;
    s.setWinner = w;
    s.games = [0, 0];
    s.tb = s.sup = false;
    if (s.won[w] === 2) { s.winner = w; s.change = false; }
    else if (s.won[0] === 1 && s.won[1] === 1 && cfg.third === 'super') s.tb = s.sup = true;
  } else if (g[0] === 6 && g[1] === 6) s.tb = true;
}

function labels(s) {
  const [a, b] = s.pts;
  if (s.tb) return [String(a), String(b)];
  if (a >= 3 && b >= 3) return a === b ? ['40', '40'] : a > b ? ['AD', '40'] : ['40', 'AD'];
  return [P[a], P[b]];
}
