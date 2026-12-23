// Local storage: settings, the guest profile, bot rating, local puzzle rating and history.
// Everything here lives only in this browser; online ratings live on the server.
const KEY = 'chess-center:';
function load(name, fallback) {
  try {
    const v = localStorage.getItem(KEY + name);
    return v ? { ...fallback, ...JSON.parse(v) } : { ...fallback };
  } catch {
    return { ...fallback };
  }
}
function save(name, value) {
  try { localStorage.setItem(KEY + name, JSON.stringify(value)); } catch { /* storage full or blocked */ }
}
function loadList(name) {
  try { return JSON.parse(localStorage.getItem(KEY + name) || '[]'); } catch { return []; }
}

export const settings = load('settings', {
  theme: 'dark', boardTheme: 'emerald', pieceSet: 'cburnett', sound: true, coords: true,
  showLegal: true, autoQueen: false, animate: true, confirmResign: true, premoves: true, puzzleRated: true,
});
export const saveSettings = () => save('settings', settings);

// Guest profile (used when not logged in)
export const local = load('profile', { name: 'Guest', avatar: 'wN:#8b6cff' });
export const saveLocal = () => save('profile', local);

// Rating against bots: earned by beating bots near your own rating
export const botRating = load('botRating', { rating: 800, games: 0, wins: 0, losses: 0, draws: 0, best: 800, history: [] });
export const saveBotRating = () => save('botRating', botRating);

// Puzzle rating kept in this browser (mirrors the server one when logged in)
export const puzzleLocal = load('puzzles', { rating: 1500, attempts: 0, solved: 0, failed: 0, streakBest: 0, history: [], seen: [] });
export const savePuzzleLocal = () => {
  puzzleLocal.history = puzzleLocal.history.slice(-400);
  puzzleLocal.seen = puzzleLocal.seen.slice(-3000);
  save('puzzles', puzzleLocal);
};

// Finished bot games (newest first)
export const botGames = loadList('botGames');
export function addBotGame(g) {
  botGames.unshift(g);
  botGames.length = Math.min(botGames.length, 200);
  save('botGames', botGames);
}
// A bot game in progress (resumed after a reload)
export const currentBotGame = {
  get: () => { try { return JSON.parse(localStorage.getItem(KEY + 'current') || 'null'); } catch { return null; } },
  set: (g) => save('current', g),
  clear: () => { try { localStorage.removeItem(KEY + 'current'); } catch {} },
};

export const BOARD_THEMES = {
  emerald: ['#ebecd0', '#779556', 'Emerald'],
  walnut: ['#f0d9b5', '#b58863', 'Walnut'],
  ocean: ['#dee3e6', '#8ca2ad', 'Ocean'],
  violet: ['#e8e2f8', '#8a76c4', 'Violet'],
  slate: ['#d7dae0', '#6f7787', 'Slate'],
  coral: ['#f6e3da', '#d88a76', 'Coral'],
  midnight: ['#9aa6bd', '#3e4a63', 'Midnight'],
  sand: ['#f4ecd6', '#c9a66b', 'Sand'],
};
export const PIECE_SETS = { cburnett: 'Classic', merida: 'Merida', maestro: 'Maestro', fantasy: 'Fantasy', chessnut: 'Chessnut' };

export function applyTheme() {
  document.documentElement.dataset.theme = settings.theme;
  const t = BOARD_THEMES[settings.boardTheme] || BOARD_THEMES.emerald;
  document.documentElement.style.setProperty('--sq-light', t[0]);
  document.documentElement.style.setProperty('--sq-dark', t[1]);
}
