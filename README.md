# School Games

Simple games for school breaks and classroom fun.

Built with Next.js (App Router), React, TypeScript, and Node.js.

## Games

- **Neon Tic-Tac-Toe** (first tile)
  - Single player vs a bot with Easy, Medium, and Hard levels.
    Hard plays perfect moves, so the best you can get is a draw.
  - Multiplayer with a room code: one player makes a room, the other
    joins with the 4-letter code.
  - Wins, losses, and draws are saved in your browser.

- **Neon Chess** (second tile)
  - All rules through `chess.js`: castling, en passant, promotion,
    check, checkmate, stalemate, threefold repetition, the fifty-move
    rule, and insufficient material.
  - Single player vs 4 bots, all powered by Stockfish 19 (WASM):
    Easy (~750 ELO), Intermediate (~1200 ELO), Hard (~1700 ELO), and
    Stockfish at full strength. The ELO levels use lower Stockfish
    skill levels and short search times, so they are close to those
    ratings, not exact.
  - Multiplayer with a room code, like tic-tac-toe. The room maker
    plays White; the joiner plays Black.
  - Game review after the game: compares the eval of the best move
    with the move played, gives each move a badge (Best, Good,
    Inaccuracy, Mistake, Blunder), and gives each player an accuracy
    score with an overall badge.
  - Wins, losses, and draws are saved in your browser.

## Run locally

```bash
npm install
npm run dev
```

`npm run dev` and `npm run build` first download the Stockfish files
into `public/stockfish/` (about 1.9 MB). They are not stored in git.

Open http://localhost:3000.

Open two browser windows (or two devices on the same network) to try
multiplayer room codes.

## Build

```bash
npm run build
npm run start
```

## Deploy on Vercel

This project is ready for Vercel. Import the GitHub repository at
https://vercel.com/new and Vercel will detect Next.js automatically.

Multiplayer rooms are stored in the server memory by default. For
multiplayer on Vercel (more than one server), add a free Upstash Redis
database and set these environment variables in Vercel:

- `UPSTASH_REDIS_REST_URL`
- `UPSTASH_REDIS_REST_TOKEN`

Without them, single player works on Vercel, and multiplayer works
while one server handles both players.

## Credits

- Chess rules: [chess.js](https://github.com/jhlywa/chess.js)
- Chess engine: [Stockfish](https://stockfishchess.org/) (GPLv3, see
  `public/stockfish/Copying.txt` after the first build), WASM build by
  [stockfish.js](https://github.com/nmrugg/stockfish.js)
