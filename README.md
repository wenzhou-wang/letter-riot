# Letter Riot

Mobile-first word grid party game (TypeScript, Preact, Vite). Solo: Classic, Daily, Survival. Multiplayer: private rooms on your own phones.

    npm install
    npm run dev -- --host   # open the "Network" URL on a phone on the same Wi-Fi
    npm test
    npm run build           # static site in dist/

- `src/core/` - game logic with no DOM, shared by the app and the room server
- `server/` - room server: a Cloudflare Worker with one Durable Object per room
- `src/ui/` - screens, touch input, sound, effects
- `src/theme.css` - colors and font
- `data/3of6game.txt` - the dictionary: Alan Beale's [12dicts](https://wordlist.aspell.net/12dicts/) word-game list
- `data/cel.txt` - alternative: [Common English Lexicon](https://github.com/Fj00/CEL) (MIT)
- `scripts/build-words.mjs` - builds the word lists; add or block words there

## Multiplayer

Run it locally (two terminals), then open the "Network" URL on phones on the same Wi-Fi:

    cd server && npm install && npm run dev   # room server on port 8787
    npm run dev -- --host                     # the game

Put it online with a free Cloudflare account:

    cd server
    npm install
    npx wrangler login
    npm run deploy                            # prints https://letter-riot.<you>.workers.dev

Then save `VITE_SERVER_URL=wss://letter-riot.<you>.workers.dev` in `.env.production`, commit and push.
Without it the live site hides "Play with friends". The server only accepts the site listed in
`ALLOWED_ORIGINS` in `server/wrangler.jsonc`.
