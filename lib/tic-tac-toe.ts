export type Mark = "X" | "O";
export type Cell = Mark | null;
export type Difficulty = "easy" | "medium" | "hard";

export type GameResult = {
  winner: Mark | null;
  line: number[] | null;
  draw: boolean;
};

export const LINES: number[][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function emptyBoard(): Cell[] {
  return Array<Cell>(9).fill(null);
}

export function otherMark(mark: Mark): Mark {
  return mark === "X" ? "O" : "X";
}

export function findResult(board: Cell[]): GameResult {
  for (const line of LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line, draw: false };
    }
  }
  return { winner: null, line: null, draw: board.every((cell) => cell !== null) };
}

function minimax(
  board: Cell[],
  turn: Mark,
  bot: Mark,
  depth: number
): number {
  const result = findResult(board);
  if (result.winner === bot) return 10 - depth;
  if (result.winner) return depth - 10;
  if (result.draw) return 0;

  if (turn === bot) {
    let best = -Infinity;
    for (let i = 0; i < 9; i++) {
      if (board[i] === null) {
        board[i] = bot;
        best = Math.max(best, minimax(board, otherMark(bot), bot, depth + 1));
        board[i] = null;
      }
    }
    return best;
  }

  let best = Infinity;
  for (let i = 0; i < 9; i++) {
    if (board[i] === null) {
      board[i] = turn;
      best = Math.min(best, minimax(board, otherMark(turn), bot, depth + 1));
      board[i] = null;
    }
  }
  return best;
}

// Perfect play: pick any move with the best score.
export function bestMove(board: Cell[], bot: Mark): number {
  let bestScore = -Infinity;
  const options: number[] = [];

  for (let i = 0; i < 9; i++) {
    if (board[i] !== null) continue;
    board[i] = bot;
    const score = minimax(board, otherMark(bot), bot, 1);
    board[i] = null;
    if (score > bestScore) {
      bestScore = score;
      options.length = 0;
      options.push(i);
    } else if (score === bestScore) {
      options.push(i);
    }
  }

  return options[Math.floor(Math.random() * options.length)];
}

function randomMove(board: Cell[]): number {
  const empty: number[] = [];
  for (let i = 0; i < 9; i++) {
    if (board[i] === null) empty.push(i);
  }
  return empty[Math.floor(Math.random() * empty.length)];
}

export function botMove(
  board: Cell[],
  bot: Mark,
  difficulty: Difficulty
): number {
  if (difficulty === "easy") return randomMove(board);
  if (difficulty === "medium" && Math.random() < 0.75) return randomMove(board);
  // Hard plays perfect moves, so it never loses.
  return bestMove(board, bot);
}
