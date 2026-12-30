import { Chess } from "chess.js";

export type ChessColor = "w" | "b";

export type ChessRoom = {
  code: string;
  fen: string;
  moves: string[];
  players: { w: string | null; b: string | null };
  winner: ChessColor | "draw" | null;
  reason: string | null;
  round: number;
  updatedAt: number;
};

export type PublicChessRoom = {
  code: string;
  fen: string;
  moves: string[];
  turn: ChessColor;
  winner: ChessColor | "draw" | null;
  reason: string | null;
  yourColor: ChessColor;
  blackJoined: boolean;
  round: number;
};

export type MoveBody = {
  from?: string;
  to?: string;
  promotion?: string;
};

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 4;
const ROOM_TTL_MS = 1000 * 60 * 60 * 6;
const KEY_PREFIX = "school-games:chess:";

type Store = Map<string, ChessRoom>;

const globalStore = globalThis as typeof globalThis & {
  __schoolGamesChessRooms?: Store;
};

function memoryStore(): Store {
  if (!globalStore.__schoolGamesChessRooms) {
    globalStore.__schoolGamesChessRooms = new Map<string, ChessRoom>();
  }
  return globalStore.__schoolGamesChessRooms;
}

function redisConfig() {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  return { url: url.replace(/\/$/, ""), token };
}

async function redisCommand(command: (string | number)[]): Promise<unknown> {
  const cfg = redisConfig();
  if (!cfg) return null;
  const res = await fetch(cfg.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${cfg.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { result?: unknown };
  return data.result ?? null;
}

export async function getChessRoom(code: string): Promise<ChessRoom | null> {
  const key = KEY_PREFIX + code;
  if (redisConfig()) {
    const raw = await redisCommand(["GET", key]);
    if (typeof raw !== "string") return null;
    try {
      const room = JSON.parse(raw) as ChessRoom;
      if (Date.now() - room.updatedAt > ROOM_TTL_MS) return null;
      return room;
    } catch {
      return null;
    }
  }
  const room = memoryStore().get(key);
  if (!room) return null;
  if (Date.now() - room.updatedAt > ROOM_TTL_MS) {
    memoryStore().delete(key);
    return null;
  }
  return room;
}

export async function saveChessRoom(room: ChessRoom): Promise<void> {
  room.updatedAt = Date.now();
  const key = KEY_PREFIX + room.code;
  if (redisConfig()) {
    await redisCommand(["SET", key, JSON.stringify(room), "EX", 60 * 60 * 6]);
    return;
  }
  memoryStore().set(key, room);
}

function randomCode(): string {
  let code = "";
  for (let i = 0; i < CODE_LENGTH; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

export async function createChessRoom(): Promise<ChessRoom> {
  let code = randomCode();
  for (let tries = 0; tries < 20; tries++) {
    if (!(await getChessRoom(code))) break;
    code = randomCode();
  }
  const room: ChessRoom = {
    code,
    fen: new Chess().fen(),
    moves: [],
    players: { w: crypto.randomUUID(), b: null },
    winner: null,
    reason: null,
    round: 1,
    updatedAt: Date.now(),
  };
  await saveChessRoom(room);
  return room;
}

export function colorForToken(room: ChessRoom, token: string): ChessColor | null {
  if (room.players.w && room.players.w === token) return "w";
  if (room.players.b && room.players.b === token) return "b";
  return null;
}

export function toPublicChessRoom(room: ChessRoom, yourColor: ChessColor): PublicChessRoom {
  const turn = new Chess(room.fen).turn() as ChessColor;
  return {
    code: room.code,
    fen: room.fen,
    moves: room.moves,
    turn,
    winner: room.winner,
    reason: room.reason,
    yourColor,
    blackJoined: room.players.b !== null,
    round: room.round,
  };
}

const PROMOTIONS = new Set(["q", "r", "b", "n"]);

export function applyChessMove(
  room: ChessRoom,
  color: ChessColor,
  move: MoveBody
): string | null {
  if (room.winner) return "This game is over.";
  const game = new Chess(room.fen);
  if (game.turn() !== color) return "It is not your turn.";
  if (typeof move.from !== "string" || typeof move.to !== "string") {
    return "Bad move.";
  }
  const promotion =
    typeof move.promotion === "string" && PROMOTIONS.has(move.promotion)
      ? (move.promotion as "q" | "r" | "b" | "n")
      : undefined;

  let played;
  try {
    played = game.move({ from: move.from, to: move.to, promotion });
  } catch {
    return "Illegal move.";
  }

  room.fen = game.fen();
  room.moves = [...room.moves, played.san];

  if (game.isCheckmate()) {
    room.winner = color;
    room.reason = "Checkmate";
  } else if (game.isStalemate()) {
    room.winner = "draw";
    room.reason = "Stalemate";
  } else if (game.isThreefoldRepetition()) {
    room.winner = "draw";
    room.reason = "Threefold repetition";
  } else if (game.isInsufficientMaterial()) {
    room.winner = "draw";
    room.reason = "Insufficient material";
  } else if (game.isDrawByFiftyMoves()) {
    room.winner = "draw";
    room.reason = "Fifty-move rule";
  } else if (game.isDraw()) {
    room.winner = "draw";
    room.reason = "Draw";
  }
  return null;
}

export function resetChessRoom(room: ChessRoom): void {
  room.fen = new Chess().fen();
  room.moves = [];
  room.winner = null;
  room.reason = null;
  room.round += 1;
}

export function normalizeChessCode(input: string): string {
  return input.trim().toUpperCase();
}
