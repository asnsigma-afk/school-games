import { Chess } from "chess.js";

const VALUES: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

// Static score in centipawns. Positive is good for White.
// This does not depend on whose turn it is, so two positions can be compared.
export function evaluateWhite(game: Chess): number {
  let score = 0;

  for (const row of game.board()) {
    for (const sq of row) {
      if (!sq) continue;
      const file = sq.square.charCodeAt(0) - 97;
      const rank = Number(sq.square[1]) - 1;
      const center = 4 - Math.abs(3.5 - file) - Math.abs(3.5 - rank);
      const base = VALUES[sq.type] ?? 0;
      const bonus = sq.type === "k" ? 0 : Math.round(center * (sq.type === "p" ? 4 : 3));
      const value = base + bonus;
      score += sq.color === "w" ? value : -value;
    }
  }

  return score;
}

export function clampEval(cp: number): number {
  return Math.max(-1000, Math.min(1000, cp));
}
