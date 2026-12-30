import { NextResponse } from "next/server";
import {
  applyChessMove,
  colorForToken,
  getChessRoom,
  normalizeChessCode,
  resetChessRoom,
  saveChessRoom,
  toPublicChessRoom,
  type MoveBody,
} from "@/lib/chess-rooms";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ code: string }> };

export async function GET(request: Request, context: Context) {
  const { code } = await context.params;
  const room = await getChessRoom(normalizeChessCode(code));
  if (!room) {
    return NextResponse.json({ error: "Room not found." }, { status: 404 });
  }
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const color = colorForToken(room, token);
  if (!color) {
    return NextResponse.json({ error: "You are not in this room." }, { status: 403 });
  }
  return NextResponse.json({ state: toPublicChessRoom(room, color) });
}

export async function POST(request: Request, context: Context) {
  const { code } = await context.params;
  const room = await getChessRoom(normalizeChessCode(code));
  if (!room) {
    return NextResponse.json({ error: "Room not found." }, { status: 404 });
  }

  let body: { action?: string; token?: string } & MoveBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  const token = typeof body.token === "string" ? body.token : "";
  const action = body.action;

  if (action === "join") {
    const existing = token ? colorForToken(room, token) : null;
    if (existing) {
      return NextResponse.json({ token, state: toPublicChessRoom(room, existing) });
    }
    if (room.players.b) {
      return NextResponse.json({ error: "This room is full." }, { status: 409 });
    }
    const newToken = crypto.randomUUID();
    room.players.b = newToken;
    await saveChessRoom(room);
    return NextResponse.json({
      token: newToken,
      state: toPublicChessRoom(room, "b"),
    });
  }

  const color = colorForToken(room, token);
  if (!color) {
    return NextResponse.json({ error: "You are not in this room." }, { status: 403 });
  }

  if (action === "move") {
    const error = applyChessMove(room, color, body);
    if (error) {
      return NextResponse.json({ error }, { status: 400 });
    }
    await saveChessRoom(room);
    return NextResponse.json({ state: toPublicChessRoom(room, color) });
  }

  if (action === "reset") {
    resetChessRoom(room);
    await saveChessRoom(room);
    return NextResponse.json({ state: toPublicChessRoom(room, color) });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
