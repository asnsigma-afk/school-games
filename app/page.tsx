import ConnectedLines from "@/components/connected-lines";
import GameTiles from "@/components/game-tiles";

export default function Home() {
  return (
    <>
      <ConnectedLines />
      <main className="page">
        <h1 className="page-title">Games</h1>
        <GameTiles />
      </main>
    </>
  );
}
