const games = [
  {
    name: "Quiz Relay",
    tag: "Teams",
    text: "Split the class into teams and race through quick questions.",
  },
  {
    name: "Word Chain",
    tag: "Language",
    text: "Each student says a word that starts with the last letter of the word before.",
  },
  {
    name: "Number Dash",
    tag: "Math",
    text: "Solve short sums against the clock and climb the score board.",
  },
  {
    name: "Memory Match",
    tag: "Focus",
    text: "Flip cards and find the pairs. A calm game for the end of the day.",
  },
];

export default function Home() {
  return (
    <main>
      <header>
        <h1>School Games</h1>
        <p>Simple games for school breaks and classroom fun.</p>
      </header>

      <section className="grid" aria-label="Games">
        {games.map((game) => (
          <article className="card" key={game.name}>
            <span className="tag">{game.tag}</span>
            <h2>{game.name}</h2>
            <p>{game.text}</p>
          </article>
        ))}
      </section>

      <footer>Built with Next.js on Node.js. Ready for Vercel.</footer>
    </main>
  );
}
