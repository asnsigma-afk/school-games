import { NextResponse } from "next/server";
import { createChessRoom, toPublicChessRoom } from "@/lib/chess-rooms";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const room = await createChessRoom();
    const token = room.players.w as string;
    return NextResponse.json({
      code: room.code,
      token,
      state: toPublicChessRoom(room, "w"),
    });
  } catch {
    return NextResponse.json({ error: "Could not make a room." }, { status: 500 });
  }
}
