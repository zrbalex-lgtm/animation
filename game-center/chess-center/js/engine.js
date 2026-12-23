// Stockfish 17.1 (lite, single-threaded WebAssembly) in a Web Worker.
// Requests are queued, so callers can simply await engine.analyse(...).
let worker = null;
let ready = null;
let listeners = [];
let chain = Promise.resolve();

function start() {
  if (ready) return ready;
  ready = new Promise((resolve, reject) => {
    try {
      worker = new Worker('engine/stockfish.js');
    } catch (e) {
      reject(e);
      return;
    }
    worker.onmessage = (e) => {
      const line = typeof e.data === 'string' ? e.data : String(e.data);
      for (const l of listeners.slice()) l(line);
    };
    worker.onerror = (e) => reject(e);
    const wait = (line) => {
      if (line.startsWith('uciok')) {
        listeners = listeners.filter((l) => l !== wait);
        send('setoption name Hash value 16');
        send('isready');
        const r2 = (l2) => { if (l2.startsWith('readyok')) { listeners = listeners.filter((x) => x !== r2); resolve(); } };
        listeners.push(r2);
      }
    };
    listeners.push(wait);
    send('uci');
  });
  return ready;
}
const send = (cmd) => worker && worker.postMessage(cmd);

// Parses "info ... score cp 34 ... pv e2e4 ..." lines into a per-multipv summary
function parseInfo(line, lines) {
  const m = line.match(/ depth (\d+)/);
  if (!m || !line.includes(' pv ')) return;
  const mpv = Number((line.match(/ multipv (\d+)/) || [0, 1])[1]);
  const sc = line.match(/ score (cp|mate) (-?\d+)/);
  if (!sc) return;
  const pv = line.split(' pv ')[1].trim().split(' ');
  const v = Number(sc[2]);
  lines[mpv - 1] = {
    depth: Number(m[1]), move: pv[0], pv,
    cp: sc[1] === 'cp' ? v : null, mate: sc[1] === 'mate' ? v : null,
    // one number to compare lines: centipawns, mates count as +-(10000 - distance)
    score: sc[1] === 'cp' ? v : (v > 0 ? 10000 - v : -10000 - v),
  };
}

export const engine = {
  ready: () => start(),
  // { fen, depth, movetime, multipv, elo (UCI_Elo or null) } -> { best, lines }
  analyse(opts) {
    const job = chain.then(() => run(opts));
    chain = job.catch(() => {});
    return job;
  },
  stop() { send('stop'); },
  newGame() { chain = chain.then(async () => { await start(); send('ucinewgame'); send('isready'); }); return chain; },
  available: () => typeof Worker !== 'undefined' && typeof WebAssembly !== 'undefined',
};

async function run({ fen, depth = 12, movetime = null, multipv = 1, elo = null, onInfo = null }) {
  await start();
  return new Promise((resolve) => {
    const lines = [];
    const on = (line) => {
      if (line.startsWith('info')) {
        parseInfo(line, lines);
        if (onInfo && lines[0]) onInfo(lines);
      } else if (line.startsWith('bestmove')) {
        listeners = listeners.filter((l) => l !== on);
        resolve({ best: line.split(' ')[1], lines: lines.filter(Boolean) });
      }
    };
    listeners.push(on);
    if (elo) {
      send('setoption name UCI_LimitStrength value true');
      send('setoption name UCI_Elo value ' + Math.max(1320, Math.min(3190, Math.round(elo))));
    } else {
      send('setoption name UCI_LimitStrength value false');
    }
    send('setoption name MultiPV value ' + multipv);
    send('position fen ' + fen);
    send(movetime ? `go movetime ${movetime}` : `go depth ${depth}`);
  });
}
