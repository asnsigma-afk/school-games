"use client";

import { useState } from "react";
import NeonTicTacToe from "@/components/neon-tic-tac-toe";

const EMPTY_TILES = [1, 2, 3];

export default function GameTiles() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <section className="tiles" aria-label="Games">
        <button
          type="button"
          className="tile tile-play"
          onClick={() => setOpen(true)}
        >
          <span className="tile-title">Neon Tic-Tac-Toe</span>
          <span className="tile-text">Play the bot or a friend by room code.</span>
        </button>
        {EMPTY_TILES.map((i) => (
          <div key={i} className="tile tile-soon" aria-hidden="true" />
        ))}
      </section>

      {open && (
        <div
          className="game-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Neon Tic-Tac-Toe"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <div className="game-panel">
            <NeonTicTacToe onClose={() => setOpen(false)} />
          </div>
        </div>
      )}
    </>
  );
}
