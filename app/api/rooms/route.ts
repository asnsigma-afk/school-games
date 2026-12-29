import { NextResponse } from "next/server";
import { createRoom, toPublicRoom } from "@/lib/rooms";

export const dynamic = "force-dynamic";

export async function POST() {
  try {
    const room = await createRoom();
    const token = room.players.X as string;
    return NextResponse.json({ code: room.code, token, state: toPublicRoom(room, "X") });
  } catch {
    return NextResponse.json({ error: "Could not make a room." }, { status: 500 });
  }
}
