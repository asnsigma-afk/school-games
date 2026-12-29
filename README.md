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

## Run locally

```bash
npm install
npm run dev
```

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
