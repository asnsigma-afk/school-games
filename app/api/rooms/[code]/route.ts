import { NextResponse } from "next/server";
import {
  applyMove,
  getRoom,
  markForToken,
  normalizeCode,
  resetRoom,
  saveRoom,
  toPublicRoom,
} from "@/lib/rooms";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ code: string }> };

export async function GET(request: Request, context: Context) {
  const { code } = await context.params;
  const room = await getRoom(normalizeCode(code));
  if (!room) {
    return NextResponse.json({ error: "Room not found." }, { status: 404 });
  }
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const mark = markForToken(room, token);
  if (!mark) {
    return NextResponse.json({ error: "You are not in this room." }, { status: 403 });
  }
  return NextResponse.json({ state: toPublicRoom(room, mark) });
}

export async function POST(request: Request, context: Context) {
  const { code } = await context.params;
  const roomCode = normalizeCode(code);
  const room = await getRoom(roomCode);
  if (!room) {
    return NextResponse.json({ error: "Room not found." }, { status: 404 });
  }

  let body: { action?: string; token?: string; index?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  const token = typeof body.token === "string" ? body.token : "";
  const action = body.action;

  if (action === "join") {
    const existing = token ? markForToken(room, token) : null;
    if (existing) {
      return NextResponse.json({ token, state: toPublicRoom(room, existing) });
    }
    if (room.players.O) {
      return NextResponse.json({ error: "This room is full." }, { status: 409 });
    }
    const newToken = crypto.randomUUID();
    room.players.O = newToken;
    await saveRoom(room);
    return NextResponse.json({
      token: newToken,
      state: toPublicRoom(room, "O"),
    });
  }

  const mark = markForToken(room, token);
  if (!mark) {
    return NextResponse.json({ error: "You are not in this room." }, { status: 403 });
  }

  if (action === "move") {
    const error = applyMove(room, mark, Number(body.index));
    if (error) {
      return NextResponse.json({ error }, { status: 400 });
    }
    await saveRoom(room);
    return NextResponse.json({ state: toPublicRoom(room, mark) });
  }

  if (action === "reset") {
    resetRoom(room);
    await saveRoom(room);
    return NextResponse.json({ state: toPublicRoom(room, mark) });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
