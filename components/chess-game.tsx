"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess, type Square } from "chess.js";
import {
  CHESS_LEVELS,
  fallbackMove,
  getBotMove,
  type ChessLevel,
  type MoveInput,
} from "@/lib/chess/engine";
import { reviewGame, type GameReview } from "@/lib/chess/review";
import type { PublicChessRoom } from "@/lib/chess-rooms";

type Outcome = "win" | "loss" | "draw";
type ChessStats = { wins: number; losses: number; draws: number };
type Screen = "menu" | "single" | "multi";
type GameResult = { winner: "w" | "b" | "draw"; reason: string };

const RECORD_KEY = "neon-chess-record";
const ZERO_RECORD: ChessStats = { wins: 0, losses: 0, draws: 0 };
const FILES = ["a", "b", "c", "d", "e", "f", "g", "h"];
const GLYPHS: Record<string, string> = {
  k: "♚",
  q: "♛",
  r: "♜",
  b: "♝",
  n: "♞",
  p: "♟",
};
const PROMO_CHOICES: { code: "q" | "r" | "b" | "n"; glyph: string; name: string }[] = [
  { code: "q", glyph: "♛", name: "Queen" },
  { code: "r", glyph: "♜", name: "Rook" },
  { code: "b", glyph: "♝", name: "Bishop" },
  { code: "n", glyph: "♞", name: "Knight" },
];

function loadRecord(): ChessStats {
  try {
    const raw = window.localStorage.getItem(RECORD_KEY);
    if (!raw) return ZERO_RECORD;
    const data = JSON.parse(raw) as Partial<ChessStats>;
    return {
      wins: Number(data.wins) || 0,
      losses: Number(data.losses) || 0,
      draws: Number(data.draws) || 0,
    };
  } catch {
    return ZERO_RECORD;
  }
}

function saveRecord(record: ChessStats) {
  try {
    window.localStorage.setItem(RECORD_KEY, JSON.stringify(record));
  } catch {
    // Storage can be blocked.
  }
}

function replay(sans: string[]): Chess {
  const g = new Chess();
  for (const san of sans) {
    try {
      g.move(san);
    } catch {
      break;
    }
  }
  return g;
}

function resultFromGame(game: Chess, mover: "w" | "b"): GameResult | null {
  if (game.isCheckmate()) return { winner: mover, reason: "Checkmate" };
  if (game.isStalemate()) return { winner: "draw", reason: "Stalemate" };
  if (game.isThreefoldRepetition()) {
    return { winner: "draw", reason: "Threefold repetition" };
  }
  if (game.isInsufficientMaterial()) {
    return { winner: "draw", reason: "Insufficient material" };
  }
  if (game.isDrawByFiftyMoves()) {
    return { winner: "draw", reason: "Fifty-move rule" };
  }
  if (game.isDraw()) return { winner: "draw", reason: "Draw" };
  return null;
}

export default function ChessGame({ onClose }: { onClose: () => void }) {
  const [screen, setScreen] = useState<Screen>("menu");
  const [record, setRecord] = useState<ChessStats>(ZERO_RECORD);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Shared board interaction
  const [selected, setSelected] = useState<string | null>(null);
  const [promo, setPromo] = useState<{ from: string; to: string } | null>(null);
  const [review, setReview] = useState<GameReview | null>(null);

  // Single player
  const [level, setLevel] = useState<ChessLevel | null>(null);
  const [sans, setSans] = useState<string[]>([]);
  const [result, setResult] = useState<GameResult | null>(null);
  const [thinking, setThinking] = useState(false);
  const botBusy = useRef(false);

  // Multiplayer
  const [joinCode, setJoinCode] = useState("");
  const [multi, setMulti] = useState<{ code: string; token: string } | null>(null);
  const [room, setRoom] = useState<PublicChessRoom | null>(null);
  const countedRound = useRef("");

  useEffect(() => {
    const r = loadRecord();
    queueMicrotask(() => setRecord(r));
  }, []);

  const addOutcome = useCallback((outcome: Outcome) => {
    setRecord((prev) => {
      const next: ChessStats =
        outcome === "win"
          ? { ...prev, wins: prev.wins + 1 }
          : outcome === "loss"
            ? { ...prev, losses: prev.losses + 1 }
            : { ...prev, draws: prev.draws + 1 };
      saveRecord(next);
      return next;
    });
  }, []);

  // ---------- Derived board view ----------

  const game = useMemo(() => {
    if (screen === "single") return replay(sans);
    if (screen === "multi" && room) return replay(room.moves);
    return new Chess();
  }, [screen, sans, room]);

  const playerColor: "w" | "b" =
    screen === "multi" && room ? room.yourColor : "w";

  const gameResult: GameResult | null =
    screen === "single"
      ? result
      : screen === "multi" && room?.winner
        ? { winner: room.winner, reason: room.reason ?? "Game over" }
        : null;

  const bothJoined = screen === "single" ? true : Boolean(room?.blackJoined);
  const myTurn =
    !gameResult &&
    (screen === "single" ? game.turn() === "w" && !thinking : game.turn() === playerColor);
  const canInteract = bothJoined && myTurn && !promo;

  const history = useMemo(() => game.history({ verbose: true }), [game]);
  const lastMove = history.length ? history[history.length - 1] : null;

  const targets = useMemo(() => {
    const map = new Map<string, boolean>();
    if (!selected || !canInteract) return map;
    try {
      for (const m of game.moves({ square: selected as Square, verbose: true })) {
        map.set(m.to, Boolean(m.promotion));
      }
    } catch {
      // Ignore bad square.
    }
    return map;
  }, [game, selected, canInteract]);

  const checkSquare = useMemo(() => {
    if (!game.inCheck()) return null;
    const side = game.turn();
    for (const row of game.board()) {
      for (const sq of row) {
        if (sq && sq.type === "k" && sq.color === side) return sq.square as string;
      }
    }
    return null;
  }, [game]);

  // ---------- Single player ----------

  const startSingle = (l: ChessLevel) => {
    setLevel(l);
    setSans([]);
    setResult(null);
    setReview(null);
    setSelected(null);
    setPromo(null);
    setError(null);
    setThinking(false);
    botBusy.current = false;
    setScreen("single");
  };

  const submitSingle = useCallback(
    (mv: MoveInput) => {
      const g = replay(sans);
      const mover = g.turn();
      let played;
      try {
        played = g.move({ from: mv.from, to: mv.to, promotion: mv.promotion });
      } catch {
        return;
      }
      setSans([...sans, played.san]);
      setSelected(null);
      setPromo(null);
      const res = resultFromGame(g, mover);
      if (res) {
        setResult(res);
        if (res.winner === "draw") addOutcome("draw");
        else if (res.winner === "w") addOutcome("win");
        else addOutcome("loss");
      }
    },
    [sans, addOutcome]
  );

  useEffect(() => {
    if (screen !== "single" || !level || result) return;
    const g = replay(sans);
    if (g.turn() !== "b" || botBusy.current) return;

    botBusy.current = true;
    setThinking(true);
    let cancelled = false;

    const run = async () => {
      let mv: MoveInput | null = null;
      try {
        mv = await getBotMove(g.fen(), level);
      } catch {
        mv = null;
      }
      if (!mv) mv = fallbackMove(g.fen(), level);
      if (cancelled) return;
      botBusy.current = false;
      setThinking(false);
      if (mv) submitSingle(mv);
    };
    void run();

    return () => {
      cancelled = true;
    };
  }, [screen, level, result, sans, submitSingle]);

  const clickSquare = (square: string) => {
    if (!canInteract || promo) return;
    const piece = game.get(square as Square);
    if (selected) {
      if (square === selected) {
        setSelected(null);
        return;
      }
      if (targets.has(square)) {
        const needsPromo = targets.get(square);
        if (needsPromo) {
          setPromo({ from: selected, to: square });
          return;
        }
        move({ from: selected, to: square });
        return;
      }
      if (piece && piece.color === game.turn()) {
        setSelected(square);
        return;
      }
      setSelected(null);
      return;
    }
    if (piece && piece.color === game.turn()) setSelected(square);
  };

  const move = (mv: MoveInput) => {
    if (screen === "single") {
      submitSingle(mv);
    } else {
      setSelected(null);
      setPromo(null);
      void roomAction({
        action: "move",
        from: mv.from,
        to: mv.to,
        promotion: mv.promotion,
      });
    }
  };

  // ---------- Multiplayer ----------

  const applyRoom = useCallback(
    (state: PublicChessRoom) => {
      setRoom(state);
      if (state.winner) {
        const key = `${state.code}:${state.round}`;
        if (countedRound.current !== key) {
          countedRound.current = key;
          if (state.winner === "draw") addOutcome("draw");
          else if (state.winner === state.yourColor) addOutcome("win");
          else addOutcome("loss");
        }
      }
    },
    [addOutcome]
  );

  const createRoom = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/chess-rooms", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not make a room.");
      setMulti({ code: data.code, token: data.token });
      countedRound.current = "";
      applyRoom(data.state);
      setReview(null);
      setSelected(null);
      setPromo(null);
      setScreen("multi");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not make a room.");
    } finally {
      setBusy(false);
    }
  };

  const joinRoom = async () => {
    const code = joinCode.trim().toUpperCase();
    if (code.length !== 4) {
      setError("Enter a 4-letter room code.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/chess-rooms/${encodeURIComponent(code)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "join" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not join the room.");
      setMulti({ code, token: data.token });
      countedRound.current = "";
      applyRoom(data.state);
      setReview(null);
      setSelected(null);
      setPromo(null);
      setScreen("multi");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not join the room.");
    } finally {
      setBusy(false);
    }
  };

  const roomAction = useCallback(
    async (
      body:
        | { action: "move"; from: string; to: string; promotion?: string }
        | { action: "reset" }
    ) => {
      if (!multi) return;
      try {
        const res = await fetch(`/api/chess-rooms/${multi.code}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...body, token: multi.token }),
        });
        const data = await res.json();
        if (res.ok) applyRoom(data.state);
        else setError(data.error || "Move failed.");
      } catch {
        setError("Connection problem.");
      }
    },
    [multi, applyRoom]
  );

  useEffect(() => {
    if (screen !== "multi" || !multi) return;
    let stop = false;
    const poll = async () => {
      try {
        const res = await fetch(
          `/api/chess-rooms/${multi.code}?token=${encodeURIComponent(multi.token)}`,
          { cache: "no-store" }
        );
        if (!res.ok) {
          if ((res.status === 404 || res.status === 403) && !stop) {
            setError("This room closed.");
          }
          return;
        }
        const data = await res.json();
        if (!stop) applyRoom(data.state);
      } catch {
        // Try again on the next poll.
      }
    };
    poll();
    const id = window.setInterval(poll, 1000);
    return () => {
      stop = true;
      window.clearInterval(id);
    };
  }, [screen, multi, applyRoom]);

  const goMenu = () => {
    setScreen("menu");
    setLevel(null);
    setSans([]);
    setResult(null);
    setThinking(false);
    botBusy.current = false;
    setMulti(null);
    setRoom(null);
    setSelected(null);
    setPromo(null);
    setReview(null);
    setError(null);
  };

  // ---------- Status text ----------

  let status = "";
  let statusClass = "";
  if (screen === "single") {
    if (result) {
      if (result.winner === "w") {
        status = `You win by ${result.reason.toLowerCase()}!`;
        statusClass = "is-win";
      } else if (result.winner === "b") {
        status = `Bot wins by ${result.reason.toLowerCase()}.`;
        statusClass = "is-loss";
      } else {
        status = `Draw by ${result.reason.toLowerCase()}.`;
        statusClass = "is-draw";
      }
    } else if (thinking || game.turn() === "b") {
      status = "Bot is thinking…";
    } else {
      status = "Your move";
    }
  } else if (screen === "multi" && room) {
    if (room.winner) {
      if (room.winner === "draw") {
        status = `Draw by ${(room.reason ?? "draw").toLowerCase()}.`;
        statusClass = "is-draw";
      } else if (room.winner === room.yourColor) {
        status = `You win by ${(room.reason ?? "checkmate").toLowerCase()}!`;
        statusClass = "is-win";
      } else {
        status = `You lose by ${(room.reason ?? "checkmate").toLowerCase()}.`;
        statusClass = "is-loss";
      }
    } else if (!room.blackJoined) {
      status = "Waiting for player 2 to join with the code.";
    } else if (room.turn === room.yourColor) {
      status = "Your move";
    } else {
      status = "Opponent's turn";
    }
  }
  if (!gameResult && game.inCheck() && bothJoined && status) {
    status += " · Check!";
  }

  const flip = playerColor === "b";
  const board = game.board();
  const movePairs: { n: number; white?: string; black?: string }[] = [];
  const allMoves = screen === "multi" && room ? room.moves : sans;
  for (let i = 0; i < allMoves.length; i += 2) {
    movePairs.push({ n: i / 2 + 1, white: allMoves[i], black: allMoves[i + 1] });
  }

  return (
    <div className="chess">
      <div className="ttt-head">
        {screen === "menu" ? (
          <span />
        ) : (
          <button type="button" className="neon-ghost" onClick={goMenu}>
            ← Menu
          </button>
        )}
        <button
          type="button"
          className="neon-ghost"
          onClick={onClose}
          aria-label="Close game"
        >
          ✕
        </button>
      </div>

      <h2 className="chess-title">Neon Chess</h2>
      <div className="ttt-record" aria-label="Your record">
        <span>
          Wins <b>{record.wins}</b>
        </span>
        <span>
          Losses <b>{record.losses}</b>
        </span>
        <span>
          Draws <b>{record.draws}</b>
        </span>
      </div>

      {screen === "menu" && (
        <div className="ttt-menu">
          <p className="ttt-label">Single Player</p>
          <div className="ttt-options">
            {CHESS_LEVELS.map((l) => (
              <button
                key={l.id}
                type="button"
                className="neon-btn"
                onClick={() => startSingle(l.id)}
              >
                <span>
                  {l.label} <em className="chess-elo">{l.elo}</em>
                </span>
                <small>{l.hint}</small>
              </button>
            ))}
          </div>

          <p className="ttt-label">Multiplayer</p>
          <button
            type="button"
            className="neon-btn neon-btn-primary"
            onClick={createRoom}
            disabled={busy}
          >
            <span>Create Room</span>
            <small>You play White. Share the code with a friend.</small>
          </button>
          <div className="ttt-join">
            <input
              className="ttt-input"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              onKeyDown={(e) => {
                if (e.key === "Enter") void joinRoom();
              }}
              placeholder="CODE"
              maxLength={4}
              aria-label="Room code"
            />
            <button
              type="button"
              className="neon-btn neon-btn-primary ttt-join-btn"
              onClick={joinRoom}
              disabled={busy}
            >
              Join
            </button>
          </div>
        </div>
      )}

      {(screen === "single" || (screen === "multi" && room)) && (
        <div className="chess-game">
          {screen === "multi" && room && (
            <div className="ttt-code">
              <span className="ttt-label">Room code</span>
              <div className="ttt-code-value">{room.code}</div>
            </div>
          )}

          <p className="ttt-meta">
            {screen === "single" && level
              ? `You are White · Bot (${CHESS_LEVELS.find((l) => l.id === level)?.label ?? level}) is Black`
              : room
                ? `You are ${room.yourColor === "w" ? "White" : "Black"}${
                    room.blackJoined ? " · Both players are in" : " · Share the code to invite a friend"
                  }`
                : ""}
          </p>

          <p className={`ttt-status ${statusClass}`}>{status}</p>

          <div className="chess-board-wrap">
            <div className="chess-board">
              {board.map((row, r) =>
                row.map((cell, c) => {
                  const fileIdx = flip ? 7 - c : c;
                  const rank = flip ? r + 1 : 8 - r;
                  const square = `${FILES[fileIdx]}${rank}`;
                  const rankIdx = rank - 1;
                  const isLight = (fileIdx + rankIdx) % 2 === 1;
                  const isSelected = selected === square;
                  const isTarget = targets.has(square);
                  const isLast =
                    lastMove?.from === square || lastMove?.to === square;
                  const isCheck = checkSquare === square;
                  const piece = cell
                    ? {
                        glyph: GLYPHS[cell.type],
                        white: cell.color === "w",
                      }
                    : null;
                  return (
                    <button
                      key={square}
                      type="button"
                      className={`chess-sq ${isLight ? "sq-light" : "sq-dark"}${
                        isSelected ? " is-selected" : ""
                      }${isTarget ? " is-target" : ""}${isLast ? " is-last" : ""}${
                        isCheck ? " is-check" : ""
                      }`}
                      onClick={() => clickSquare(square)}
                      aria-label={
                        piece
                          ? `${square}: ${piece.white ? "white" : "black"} piece`
                          : `${square}: empty`
                      }
                    >
                      {piece && (
                        <span
                          className={`chess-piece ${piece.white ? "piece-w" : "piece-b"}`}
                        >
                          {piece.glyph}
                        </span>
                      )}
                      {isTarget && <span className="chess-dot" aria-hidden="true" />}
                    </button>
                  );
                })
              )}
            </div>

            {promo && (
              <div className="chess-promo" role="dialog" aria-label="Choose promotion">
                <p>Promote to</p>
                <div className="chess-promo-row">
                  {PROMO_CHOICES.map((p) => (
                    <button
                      key={p.code}
                      type="button"
                      className="neon-ghost chess-promo-btn"
                      onClick={() =>
                        move({ from: promo.from, to: promo.to, promotion: p.code })
                      }
                      aria-label={p.name}
                    >
                      {p.glyph}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {movePairs.length > 0 && (
            <div className="chess-moves" aria-label="Moves">
              {movePairs.map((p) => (
                <span key={p.n} className="chess-move-pair">
                  <b>{p.n}.</b> {p.white} {p.black ?? ""}
                </span>
              ))}
            </div>
          )}

          <div className="ttt-actions">
            {gameResult ? (
              <button
                type="button"
                className="neon-btn neon-btn-primary ttt-small-btn"
                onClick={() => {
                  if (screen === "single" && level) startSingle(level);
                  else if (multi) {
                    setReview(null);
                    setSelected(null);
                    setPromo(null);
                    void roomAction({ action: "reset" });
                  }
                }}
              >
                Play again
              </button>
            ) : (
              <button
                type="button"
                className="neon-btn ttt-small-btn"
                onClick={goMenu}
              >
                {screen === "single" ? "Change level" : "Leave room"}
              </button>
            )}

            {gameResult && !review && (
              <button
                type="button"
                className="neon-btn neon-btn-primary ttt-small-btn"
                onClick={() => setReview(reviewGame(allMoves))}
              >
                Review game
              </button>
            )}
            {gameResult && review && (
              <button
                type="button"
                className="neon-btn ttt-small-btn"
                onClick={() => setReview(null)}
              >
                Hide review
              </button>
            )}
          </div>

          {review && (
            <div className="chess-review">
              <p className="ttt-label">Game review</p>
              <div className="chess-review-cards">
                {[review.white, review.black]
                  .sort(
                    (a, b) =>
                      Number(b.color === playerColor) -
                      Number(a.color === playerColor)
                  )
                  .map((side) => (
                    <div
                      key={side.color}
                      className={`chess-review-card${
                        side.color === playerColor ? " is-you" : ""
                      }`}
                    >
                      <div className="chess-review-top">
                        <span>
                          {side.label}
                          {side.color === playerColor ? " (you)" : ""}
                        </span>
                        <span className="chess-accuracy">{side.accuracy}%</span>
                      </div>
                      <span className={`chess-badge badge-${side.badge.toLowerCase().replace(/\s+/g, "-")}`}>
                        {side.badge}
                      </span>
                      <div className="chess-counts">
                        Best {side.counts.Best} · Good {side.counts.Good} · Inaccuracy{" "}
                        {side.counts.Inaccuracy} · Mistake {side.counts.Mistake} · Blunder{" "}
                        {side.counts.Blunder}
                      </div>
                    </div>
                  ))}
              </div>

              <div className="chess-review-moves">
                {review.moves.map((m) => (
                  <div key={m.ply} className="chess-review-move">
                    <b>
                      {m.color === "w" ? `${m.moveNumber}.` : `${m.moveNumber}…`}
                    </b>
                    <span className={m.color === "w" ? "ttt-x" : "ttt-o"}>
                      {m.san}
                    </span>
                    <span
                      className={`chess-badge badge-${m.badge.toLowerCase()}`}
                    >
                      {m.badge}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {error && <p className="ttt-error">{error}</p>}
    </div>
  );
}
