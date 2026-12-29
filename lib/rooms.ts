import { emptyBoard, findResult, otherMark } from "@/lib/tic-tac-toe";
import type { Cell, Mark } from "@/lib/tic-tac-toe";

export type Room = {
  code: string;
  board: Cell[];
  turn: Mark;
  players: { X: string | null; O: string | null };
  winner: Mark | "draw" | null;
  line: number[] | null;
  round: number;
  updatedAt: number;
};

export type PublicRoom = {
  code: string;
  board: Cell[];
  turn: Mark;
  winner: Mark | "draw" | null;
  line: number[] | null;
  yourMark: Mark;
  oJoined: boolean;
  round: number;
};

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 4;
const ROOM_TTL_MS = 1000 * 60 * 60 * 6;
const KEY_PREFIX = "school-games:room:";

type Store = Map<string, Room>;

const globalStore = globalThis as typeof globalThis & {
  __schoolGamesRooms?: Store;
};

function memoryStore(): Store {
  if (!globalStore.__schoolGamesRooms) {
    globalStore.__schoolGamesRooms = new Map<string, Room>();
  }
  return globalStore.__schoolGamesRooms;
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

export async function getRoom(code: string): Promise<Room | null> {
  const key = KEY_PREFIX + code;
  const cfg = redisConfig();
  if (cfg) {
    const raw = await redisCommand(["GET", key]);
    if (typeof raw !== "string") return null;
    try {
      const room = JSON.parse(raw) as Room;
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

export async function saveRoom(room: Room): Promise<void> {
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

export async function createRoom(): Promise<Room> {
  let code = randomCode();
  for (let tries = 0; tries < 20; tries++) {
    if (!(await getRoom(code))) break;
    code = randomCode();
  }
  const room: Room = {
    code,
    board: emptyBoard(),
    turn: "X",
    players: { X: crypto.randomUUID(), O: null },
    winner: null,
    line: null,
    round: 1,
    updatedAt: Date.now(),
  };
  await saveRoom(room);
  return room;
}

export function markForToken(room: Room, token: string): Mark | null {
  if (room.players.X && room.players.X === token) return "X";
  if (room.players.O && room.players.O === token) return "O";
  return null;
}

export function toPublicRoom(room: Room, yourMark: Mark): PublicRoom {
  return {
    code: room.code,
    board: room.board,
    turn: room.turn,
    winner: room.winner,
    line: room.line,
    yourMark,
    oJoined: room.players.O !== null,
    round: room.round,
  };
}

export function applyMove(room: Room, mark: Mark, index: number): string | null {
  if (room.winner) return "This game is over.";
  if (room.turn !== mark) return "It is not your turn.";
  if (!Number.isInteger(index) || index < 0 || index > 8) return "Bad move.";
  if (room.board[index] !== null) return "That square is taken.";

  room.board[index] = mark;
  const result = findResult(room.board);
  if (result.winner) room.winner = result.winner;
  else if (result.draw) room.winner = "draw";
  room.line = result.line;
  if (!room.winner) room.turn = otherMark(mark);
  return null;
}

export function resetRoom(room: Room): void {
  room.board = emptyBoard();
  room.turn = "X";
  room.winner = null;
  room.line = null;
  room.round += 1;
}

export function normalizeCode(input: string): string {
  return input.trim().toUpperCase();
}
