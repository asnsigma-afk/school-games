import { Chess, type Move } from "chess.js";
import { evaluateWhite } from "@/lib/chess/eval";

export type ChessLevel = "easy" | "intermediate" | "hard" | "stockfish";

export type MoveInput = {
  from: string;
  to: string;
  promotion?: "q" | "r" | "b" | "n";
};

export const CHESS_LEVELS: {
  id: ChessLevel;
  label: string;
  elo: string;
  hint: string;
}[] = [
  { id: "easy", label: "Easy", elo: "~750 ELO", hint: "Simple moves. A good first game." },
  { id: "intermediate", label: "Intermediate", elo: "~1200 ELO", hint: "Sees short tactics and captures." },
  { id: "hard", label: "Hard", elo: "~1700 ELO", hint: "Punishes most mistakes." },
  { id: "stockfish", label: "Stockfish", elo: "Full strength", hint: "The real Stockfish 19 engine." },
];

// ---------- Fallback engine (used if Stockfish cannot load) ----------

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

function toInput(m: Move): MoveInput {
  const promo = m.promotion;
  return {
    from: m.from,
    to: m.to,
    promotion:
      promo === "q" || promo === "r" || promo === "b" || promo === "n"
        ? promo
        : undefined,
  };
}

export function fallbackMove(fen: string, level: ChessLevel): MoveInput | null {
  const game = new Chess(fen);
  const moves = game.moves({ verbose: true });
  if (moves.length === 0) return null;

  if (level === "easy") {
    const captures = moves.filter((m) => m.captured);
    const pool = captures.length > 0 && Math.random() < 0.5 ? captures : moves;
    return toInput(pool[Math.floor(Math.random() * pool.length)]);
  }

  if (level === "intermediate" && Math.random() < 0.2) {
    return toInput(moves[Math.floor(Math.random() * moves.length)]);
  }

  const depth = level === "intermediate" ? 1 : 2;
  const scored = moves.map((m) => {
    game.move({ from: m.from, to: m.to, promotion: m.promotion });
    const score = -negamax(game, depth, -Infinity, Infinity);
    game.undo();
    return { m, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return toInput(scored[0].m);
}

// ---------- Stockfish (WASM worker in the browser) ----------

const STOCKFISH_URL = "/stockfish/stockfish-19-lite-single.js";

let worker: Worker | null = null;
let readyPromise: Promise<void> | null = null;
let lineHandlers: ((line: string) => void)[] = [];
let queue: Promise<unknown> = Promise.resolve();

function emitLine(line: string) {
  for (const handler of [...lineHandlers]) handler(line);
}

function ensureReady(): Promise<void> {
  if (readyPromise) return readyPromise;

  readyPromise = new Promise<void>((resolve, reject) => {
    try {
      if (typeof window === "undefined" || typeof Worker === "undefined") {
        throw new Error("Workers are not supported here.");
      }
      const w = new Worker(STOCKFISH_URL);
      worker = w;
      let settled = false;

      w.onmessage = (event: MessageEvent) => {
        const raw: unknown = event.data;
        const text =
          typeof raw === "string"
            ? raw
            : raw && typeof raw === "object" && "data" in raw && typeof (raw as { data: unknown }).data === "string"
              ? ((raw as { data: string }).data)
              : "";
        if (!text) return;
        for (const part of text.split(/\r?\n/)) {
          const line = part.trim();
          if (!line) continue;
          if (!settled && line === "uciok") {
            settled = true;
            resolve();
          }
          emitLine(line);
        }
      };

      w.onerror = () => {
        if (!settled) {
          settled = true;
          reject(new Error("Stockfish failed to load."));
        }
      };

      window.setTimeout(() => {
        if (!settled) {
          settled = true;
          reject(new Error("Stockfish took too long to load."));
        }
      }, 20000);

      w.postMessage("uci");
    } catch (e) {
      reject(e instanceof Error ? e : new Error("Stockfish failed to load."));
    }
  });

  readyPromise.catch(() => {
    try {
      worker?.terminate();
    } catch {
      // Ignore.
    }
    worker = null;
    readyPromise = null;
    lineHandlers = [];
  });

  return readyPromise;
}

function waitFor(pred: (line: string) => boolean, timeoutMs: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      window.clearTimeout(timer);
      lineHandlers = lineHandlers.filter((h) => h !== handler);
    };
    const handler = (line: string) => {
      if (pred(line)) {
        cleanup();
        resolve(line);
      }
    };
    const timer = window.setTimeout(() => {
      cleanup();
      reject(new Error("Stockfish timed out."));
    }, timeoutMs);
    lineHandlers.push(handler);
  });
}

const STOCKFISH_SETTINGS: Record<ChessLevel, { skill: number; go: string }> = {
  easy: { skill: 0, go: "go depth 1" },
  intermediate: { skill: 6, go: "go movetime 250" },
  hard: { skill: 13, go: "go movetime 900" },
  stockfish: { skill: 20, go: "go movetime 1300" },
};

async function stockfishMove(fen: string, level: ChessLevel): Promise<MoveInput> {
  await ensureReady();
  const w = worker;
  if (!w) throw new Error("Stockfish is not ready.");

  const cfg = STOCKFISH_SETTINGS[level];
  w.postMessage(`setoption name Skill Level value ${cfg.skill}`);
  w.postMessage("isready");
  await waitFor((l) => l === "readyok", 10000).catch(() => {});
  w.postMessage(`position fen ${fen}`);
  const bestLine = waitFor((l) => l.startsWith("bestmove"), 25000);
  w.postMessage(cfg.go);
  const line = await bestLine;

  const uci = line.split(/\s+/)[1] ?? "";
  if (uci.length < 4) throw new Error("Stockfish gave no move.");
  const promo = uci.length > 4 ? (uci[4] as "q" | "r" | "b" | "n") : undefined;
  return { from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: promo };
}

export function getBotMove(fen: string, level: ChessLevel): Promise<MoveInput | null> {
  const run = async (): Promise<MoveInput | null> => {
    try {
      return await stockfishMove(fen, level);
    } catch {
      return fallbackMove(fen, level);
    }
  };
  const next = queue.then(run, run);
  queue = next.catch(() => null);
  return next;
}
