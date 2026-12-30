"use client";

import { useState } from "react";
import NeonTicTacToe from "@/components/neon-tic-tac-toe";
import ChessGame from "@/components/chess-game";

type OpenGame = "ttt" | "chess" | null;

export default function GameTiles() {
  const [open, setOpen] = useState<OpenGame>(null);

  return (
    <>
      <section className="tiles" aria-label="Games">
        <button
          type="button"
          className="tile tile-play"
          onClick={() => setOpen("ttt")}
        >
          <span className="tile-title">Neon Tic-Tac-Toe</span>
          <span className="tile-text">Play the bot or a friend by room code.</span>
        </button>
        <button
          type="button"
          className="tile tile-play"
          onClick={() => setOpen("chess")}
        >
          <span className="tile-title">Neon Chess</span>
          <span className="tile-text">
            4 bots, room-code multiplayer, and a game review.
          </span>
        </button>
        {[1, 2].map((i) => (
          <div key={i} className="tile tile-soon" aria-hidden="true" />
        ))}
      </section>

      {open && (
        <div
          className="game-modal"
          role="dialog"
          aria-modal="true"
          aria-label={open === "ttt" ? "Neon Tic-Tac-Toe" : "Neon Chess"}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpen(null);
          }}
        >
          <div className="game-panel">
            {open === "ttt" ? (
              <NeonTicTacToe onClose={() => setOpen(null)} />
            ) : (
              <ChessGame onClose={() => setOpen(null)} />
            )}
          </div>
        </div>
      )}
    </>
  );
}
