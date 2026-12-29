export default function Home() {
  return (
    <main className="page">
      <h1 className="page-title">Games</h1>
      <section className="tiles" aria-label="Games">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="tile" />
        ))}
      </section>
    </main>
  );
}
