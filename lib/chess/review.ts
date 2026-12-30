import { Chess } from "chess.js";
import { evaluateWhite } from "@/lib/chess/eval";

export type MoveBadge = "Best" | "Good" | "Inaccuracy" | "Mistake" | "Blunder";
export type ChessColor = "w" | "b";

export type ReviewedMove = {
  ply: number;
  moveNumber: number;
  color: ChessColor;
  san: string;
  loss: number;
  badge: MoveBadge;
  evalAfterWhite: number;
};

export type PlayerReview = {
  color: ChessColor;
  label: string;
  accuracy: number;
  badge: string;
  counts: Record<MoveBadge, number>;
};

export type GameReview = {
  moves: ReviewedMove[];
  white: PlayerReview;
  black: PlayerReview;
};

function negamax(game: Chess, depth: number, alpha: number, beta: number): number {
  if (game.isCheckmate()) return -100000 - depth;
  if (game.isDraw() || game.isStalemate()) return 0;
  if (depth <= 0) {
    const e = evaluateWhite(game);
    return game.turn() === "w" ? e : -e;
  }

  const moves = game.moves({ verbose: true });
  moves.sort((a, b) => Number(Boolean(b.captured)) - Number(Boolean(a.captured)));
  let best = -Infinity;
  for (const m of moves) {
    game.move({ from: m.from, to: m.to, promotion: m.promotion });
    const score = -negamax(game, depth - 1, -beta, -alpha);
    game.undo();
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

function badgeForLoss(loss: number): MoveBadge {
  if (loss <= 15) return "Best";
  if (loss <= 50) return "Good";
  if (loss <= 100) return "Inaccuracy";
  if (loss <= 200) return "Mistake";
  return "Blunder";
}

function overallBadge(accuracy: number): string {
  if (accuracy >= 90) return "Brilliant";
  if (accuracy >= 80) return "Great";
  if (accuracy >= 70) return "Solid";
  if (accuracy >= 55) return "Shaky";
  return "Needs practice";
}

const MATE_SCORE = 5000;

function clampScore(cp: number): number {
  return Math.max(-MATE_SCORE, Math.min(MATE_SCORE, cp));
}

// Simple review: compare the eval of the best move with the eval of the move played.
export function reviewGame(sans: string[]): GameReview {
  const game = new Chess();
  const moves: ReviewedMove[] = [];
  const sums: Record<ChessColor, { total: number; count: number }> = {
    w: { total: 0, count: 0 },
    b: { total: 0, count: 0 },
  };

  for (let i = 0; i < sans.length; i++) {
    const mover = game.turn();

    // Best score the mover could get in this position (mover move + best reply).
    let bestBefore = 0;
    try {
      bestBefore = clampScore(negamax(game, 2, -Infinity, Infinity));
    } catch {
      bestBefore = 0;
    }

    try {
      game.move(sans[i]);
    } catch {
      break;
    }

    // Score the mover gets after the move played (opponent's best reply counts).
    let afterForMover = 0;
    try {
      afterForMover = clampScore(-negamax(game, 1, -Infinity, Infinity));
    } catch {
      afterForMover = 0;
    }

    const loss = Math.min(
      1500,
      Math.max(0, Math.round(bestBefore - afterForMover))
    );
    const badge = badgeForLoss(loss);

    moves.push({
      ply: i + 1,
      moveNumber: Math.floor(i / 2) + 1,
      color: mover,
      san: sans[i],
      loss,
      badge,
      evalAfterWhite: evaluateWhite(game),
    });

    const moveAccuracy = Math.max(0, Math.min(100, 100 - loss / 8));
    sums[mover].total += moveAccuracy;
    sums[mover].count += 1;
  }

  const build = (color: ChessColor, label: string): PlayerReview => {
    const accuracy = sums[color].count
      ? Math.round(sums[color].total / sums[color].count)
      : 100;
    const counts: Record<MoveBadge, number> = {
      Best: 0,
      Good: 0,
      Inaccuracy: 0,
      Mistake: 0,
      Blunder: 0,
    };
    for (const m of moves) {
      if (m.color === color) counts[m.badge] += 1;
    }
    return {
      color,
      label,
      accuracy,
      badge: overallBadge(accuracy),
      counts,
    };
  };

  return {
    moves,
    white: build("w", "White"),
    black: build("b", "Black"),
  };
}
