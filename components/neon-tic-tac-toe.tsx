"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  botMove,
  emptyBoard,
  findResult,
  type Cell,
  type Difficulty,
  type Mark,
} from "@/lib/tic-tac-toe";
import type { PublicRoom } from "@/lib/rooms";

type Outcome = "win" | "loss" | "draw";
type Record = { wins: number; losses: number; draws: number };
type Screen = "menu" | "single" | "multi";

const RECORD_KEY = "neon-ttt-record";
const ZERO_RECORD: Record = { wins: 0, losses: 0, draws: 0 };

const DIFFICULTIES: { id: Difficulty; label: string; hint: string }[] = [
  { id: "easy", label: "Easy", hint: "Random moves. Good for warm-up." },
  { id: "medium", label: "Medium", hint: "Smart most of the time, random sometimes." },
  { id: "hard", label: "Hard", hint: "Perfect play. You can only draw." },
];

function loadRecord(): Record {
  try {
    const raw = window.localStorage.getItem(RECORD_KEY);
    if (!raw) return ZERO_RECORD;
    const data = JSON.parse(raw) as Partial<Record>;
    return {
      wins: Number(data.wins) || 0,
      losses: Number(data.losses) || 0,
      draws: Number(data.draws) || 0,
    };
  } catch {
    return ZERO_RECORD;
  }
}

function saveRecord(record: Record) {
  try {
    window.localStorage.setItem(RECORD_KEY, JSON.stringify(record));
  } catch {
    // Storage can be blocked.
  }
}

export default function NeonTicTacToe({ onClose }: { onClose: () => void }) {
  const [screen, setScreen] = useState<Screen>("menu");
  const [record, setRecord] = useState<Record>(ZERO_RECORD);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Single player
  const [difficulty, setDifficulty] = useState<Difficulty | null>(null);
  const [board, setBoard] = useState<Cell[]>(emptyBoard);
  const [turn, setTurn] = useState<Mark>("X");

  // Multiplayer
  const [joinCode, setJoinCode] = useState("");
  const [multi, setMulti] = useState<{ code: string; token: string } | null>(null);
  const [room, setRoom] = useState<PublicRoom | null>(null);
  const countedRound = useRef("");

  useEffect(() => {
    const r = loadRecord();
    queueMicrotask(() => setRecord(r));
  }, []);

  const addOutcome = useCallback((outcome: Outcome) => {
    setRecord((prev) => {
      const next: Record =
        outcome === "win"
          ? { ...prev, wins: prev.wins + 1 }
          : outcome === "loss"
            ? { ...prev, losses: prev.losses + 1 }
            : { ...prev, draws: prev.draws + 1 };
      saveRecord(next);
      return next;
    });
  }, []);

  // ---------- Single player ----------

  const startSingle = (d: Difficulty) => {
    setDifficulty(d);
    setBoard(emptyBoard());
    setTurn("X");
    setError(null);
    countedRound.current = "";
    setScreen("single");
  };

  const playSingleCell = (index: number) => {
    if (!difficulty || turn !== "X" || board[index] !== null) return;
    if (findResult(board).winner || findResult(board).draw) return;
    const next = [...board];
    next[index] = "X";
    setBoard(next);
    const res = findResult(next);
    if (res.winner === "X") addOutcome("win");
    else if (res.draw) addOutcome("draw");
    else setTurn("O");
  };

  useEffect(() => {
    if (screen !== "single" || !difficulty || turn !== "O") return;
    const timer = window.setTimeout(() => {
      setBoard((prev) => {
        const res = findResult(prev);
        if (res.winner || res.draw) return prev;
        const next = [...prev];
        next[botMove(prev, "O", difficulty)] = "O";
        const after = findResult(next);
        if (after.winner === "O") addOutcome("loss");
        else if (after.draw) addOutcome("draw");
        return next;
      });
      setTurn("X");
    }, 450);
    return () => window.clearTimeout(timer);
  }, [screen, difficulty, turn, board, addOutcome]);

  // ---------- Multiplayer ----------

  const applyRoom = useCallback(
    (state: PublicRoom) => {
      setRoom(state);
      if (state.winner) {
        const key = `${state.code}:${state.round}`;
        if (countedRound.current !== key) {
          countedRound.current = key;
          if (state.winner === "draw") addOutcome("draw");
          else if (state.winner === state.yourMark) addOutcome("win");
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
      const res = await fetch("/api/rooms", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not make a room.");
      setMulti({ code: data.code, token: data.token });
      countedRound.current = "";
      applyRoom(data.state);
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
      const res = await fetch(`/api/rooms/${encodeURIComponent(code)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "join" }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not join the room.");
      setMulti({ code, token: data.token });
      countedRound.current = "";
      applyRoom(data.state);
      setScreen("multi");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not join the room.");
    } finally {
      setBusy(false);
    }
  };

  const roomAction = useCallback(
    async (body: { action: "move"; index: number } | { action: "reset" }) => {
      if (!multi) return;
      try {
        const res = await fetch(`/api/rooms/${multi.code}`, {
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
          `/api/rooms/${multi.code}?token=${encodeURIComponent(multi.token)}`,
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

  const playRoomCell = (index: number) => {
    if (!room || room.winner || !room.oJoined) return;
    if (room.turn !== room.yourMark || room.board[index] !== null) return;
    setError(null);
    void roomAction({ action: "move", index });
  };

  const goMenu = () => {
    setScreen("menu");
    setMulti(null);
    setRoom(null);
    setError(null);
    setDifficulty(null);
    setBoard(emptyBoard());
    setTurn("X");
  };

  // ---------- View helpers ----------

  const singleResult = findResult(board);
  const singleWinner: Mark | "draw" | null =
    singleResult.winner ?? (singleResult.draw ? "draw" : null);

  const yourTurn = room ? room.turn === room.yourMark : false;

  let multiStatus = "";
  let multiStatusClass = "";
  if (room) {
    if (room.winner === "draw") {
      multiStatus = "Draw.";
      multiStatusClass = "is-draw";
    } else if (room.winner) {
      const won = room.winner === room.yourMark;
      multiStatus = won ? "You win!" : "You lose.";
      multiStatusClass = won ? "is-win" : "is-loss";
    } else if (!room.oJoined) {
      multiStatus = "Waiting for player 2 to join with the code.";
    } else if (yourTurn) {
      multiStatus = "Your turn";
    } else {
      multiStatus = "Opponent's turn";
    }
  }

  return (
    <div className="ttt">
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

      <h2 className="ttt-title">Neon Tic-Tac-Toe</h2>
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
            {DIFFICULTIES.map((d) => (
              <button
                key={d.id}
                type="button"
                className="neon-btn"
                onClick={() => startSingle(d.id)}
              >
                <span>{d.label} Bot</span>
                <small>{d.hint}</small>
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
            <small>Get a code and share it with a friend.</small>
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

      {screen === "single" && difficulty && (
        <div className="ttt-game">
          <p className="ttt-meta">
            You are <span className="ttt-x">X</span> · Bot ({difficulty}) is{" "}
            <span className="ttt-o">O</span>
          </p>
          <p
            className={`ttt-status ${
              singleWinner === "X"
                ? "is-win"
                : singleWinner === "O"
                  ? "is-loss"
                  : singleWinner === "draw"
                    ? "is-draw"
                    : ""
            }`}
          >
            {singleWinner === "X"
              ? "You win!"
              : singleWinner === "O"
                ? "Bot wins."
                : singleWinner === "draw"
                  ? "Draw."
                  : turn === "X"
                    ? "Your turn"
                    : "Bot is thinking…"}
          </p>
          <BoardView
            board={board}
            line={singleResult.line}
            onCell={playSingleCell}
            disabled={turn !== "X" || singleWinner !== null}
          />
          <div className="ttt-actions">
            <button
              type="button"
              className="neon-btn neon-btn-primary ttt-small-btn"
              onClick={() => startSingle(difficulty)}
            >
              Play again
            </button>
            <button type="button" className="neon-btn ttt-small-btn" onClick={goMenu}>
              Change difficulty
            </button>
          </div>
        </div>
      )}

      {screen === "multi" && room && (
        <div className="ttt-game">
          <div className="ttt-code">
            <span className="ttt-label">Room code</span>
            <div className="ttt-code-value">{room.code}</div>
          </div>
          <p className="ttt-meta">
            You are <span className={room.yourMark === "X" ? "ttt-x" : "ttt-o"}>{room.yourMark}</span>
            {room.oJoined ? " · Both players are in" : " · Share the code to invite a friend"}
          </p>
          <p className={`ttt-status ${multiStatusClass}`}>{multiStatus}</p>
          <BoardView
            board={room.board}
            line={room.line}
            onCell={playRoomCell}
            disabled={
              !room.oJoined ||
              room.winner !== null ||
              room.turn !== room.yourMark
            }
          />
          <div className="ttt-actions">
            <button
              type="button"
              className="neon-btn neon-btn-primary ttt-small-btn"
              onClick={() => void roomAction({ action: "reset" })}
            >
              New round
            </button>
            <button type="button" className="neon-btn ttt-small-btn" onClick={goMenu}>
              Leave room
            </button>
          </div>
        </div>
      )}

      {error && <p className="ttt-error">{error}</p>}
    </div>
  );
}

function BoardView({
  board,
  line,
  onCell,
  disabled,
}: {
  board: Cell[];
  line: number[] | null;
  onCell: (index: number) => void;
  disabled: boolean;
}) {
  return (
    <div className="ttt-board">
      {board.map((cell, i) => {
        const winning = line?.includes(i) ?? false;
        return (
          <button
            key={i}
            type="button"
            className={`ttt-cell${winning ? " is-win" : ""}`}
            onClick={() => onCell(i)}
            disabled={disabled || cell !== null}
            aria-label={cell ? `Square ${i + 1}: ${cell}` : `Square ${i + 1}: empty`}
          >
            {cell && (
              <span className={`ttt-mark ${cell === "X" ? "ttt-x" : "ttt-o"}`}>
                {cell}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
