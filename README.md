# Letter Riot

Mobile-first word grid party game (TypeScript, Preact, Vite). Solo: Classic, Daily, Survival.

    npm install
    npm run dev -- --host   # open the "Network" URL on a phone on the same Wi-Fi
    npm test
    npm run build           # static site in dist/

- `src/core/` - game logic with no DOM, so a multiplayer server can reuse it
- `src/ui/` - screens, touch input, sound, effects
- `src/theme.css` - colors and font
- `data/cel.txt` - the dictionary: [Common English Lexicon](https://github.com/Fj00/CEL) (MIT)
- `scripts/build-words.mjs` - builds the word lists; add or block words there
