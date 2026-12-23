// Elo rating math (the same formulas run on the server for online games and puzzles)
export const expected = (a, b) => 1 / (1 + Math.pow(10, (b - a) / 400));

// K-factor: big while a rating is provisional, smaller once it settles, smallest at the top
export function kFactor(games, rating, provisionalGames = 20) {
  if (games < provisionalGames) return 40;
  return rating >= 2400 ? 10 : 20;
}

// New rating after a result (score: 1 win, 0.5 draw, 0 loss)
export function rate(rating, opponent, score, games, k = kFactor(games, rating)) {
  const delta = Math.round(k * (score - expected(rating, opponent)));
  return { rating: Math.max(100, rating + delta), delta };
}

export const isProvisional = (games, n = 20) => games < n;
