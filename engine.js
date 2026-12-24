// Reglas del marcador. El partido es una lista de puntos (0 = nosotros, 1 = ellos).
export const DEUCE = { uno: 1, oro: 0, star: 2, clasico: Infinity };
const P = ['0', '15', '30', '40'];

export function compute(log, cfg) {
  const s = { sets: [], won: [0, 0], games: [0, 0], pts: [0, 0], tb: false, sup: false, total: 0, winner: null, change: false };
  for (const w of log) add(s, w, cfg);
  const n = s.pts[0] + s.pts[1];
  const starter = (cfg.first + s.total) % 2;
  s.server = s.tb && Math.floor((n + 1) / 2) % 2 ? 1 - starter : starter;
  s.golden = isGolden(s, cfg);
  s.side = s.golden ? 'elige' : n % 2 ? 'izquierda' : 'derecha';
  s.label = labels(s);
  return s;
}

function isGolden(s, cfg) {
  const [a, b] = s.pts;
  return !s.tb && a === b && a >= 3 && a - 2 > DEUCE[cfg.deuce];
}

function add(s, w, cfg) {
  if (s.winner !== null) return;
  const l = 1 - w, golden = isGolden(s, cfg);
  s.change = false;
  s.pts[w]++;
  const a = s.pts[w], b = s.pts[l];
  if (s.tb) {
    if (a >= (s.sup ? 10 : 7) && a - b >= 2) return winGame(s, w, cfg);
    if ((a + b) % 6 === 0) s.change = true;
  } else if (golden || (a >= 4 && a - b >= 2)) winGame(s, w, cfg);
}

function winGame(s, w, cfg) {
  const wasTb = s.tb, tb = wasTb ? [...s.pts] : null, sup = s.sup;
  s.games[w]++;
  s.total++;
  s.pts = [0, 0];
  const g = s.games, sum = g[0] + g[1];
  s.change = sum % 2 === 1;
  if (wasTb || (g[w] >= 6 && g[w] - g[1 - w] >= 2)) {
    s.sets.push({ g: sup ? tb : [...g], tb: sup ? null : tb });
    s.won[w]++;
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

export function phrase(s, names) {
  const setTxt = s.sets.map(x => `${x.g[0]} ${x.g[1]}`).join(', ');
  if (s.winner !== null) return `Partido para ${names[s.winner]}. ${setTxt}.`;
  const vs = (a, b) => a === b ? `${a} iguales` : `${Math.max(a, b)} a ${Math.min(a, b)}, arriba ${names[a > b ? 0 : 1]}`;
  const out = [], [x, y] = s.label;
  if (s.golden) out.push('Punto de oro');
  else if (x === 'AD' || y === 'AD') out.push(`Ventaja ${names[x === 'AD' ? 0 : 1]}`);
  else if (x === '0' && y === '0') out.push(s.tb ? 'Empieza el tie break' : 'Empieza el game');
  else out.push((s.tb ? 'Tie break. ' : '') + (x === y ? `${x} iguales` : `${names[0]} ${x}, ${names[1]} ${y}`));
  if (!s.sup) out.push(`Games: ${vs(...s.games)}`);
  if (s.sets.length) out.push(`Sets: ${vs(...s.won)}`);
  out.push(`Saque: ${names[s.server]}`);
  return out.join('. ') + '.';
}
