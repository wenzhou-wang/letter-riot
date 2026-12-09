export function Logo() {
  return (
    <h1 class="logo" aria-label="Letter Riot">
      {['LETTER', 'RIOT'].map((word, row) => (
        <span class="logo-row" key={word}>
          {[...word].map((letter, i) => (
            <span class="logo-tile" key={i} style={{ '--tilt': `${((i + row) % 2 ? 1 : -1) * 5}deg`, animationDelay: `${(i + row * 6) * 90}ms` }}>
              {letter}
            </span>
          ))}
        </span>
      ))}
    </h1>
  );
}
