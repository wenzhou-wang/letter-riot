# Letter Riot

Mobile-first word grid party game (TypeScript, Preact, Vite). Solo (works offline after the first visit): Classic, Daily, Survival (stuck for 20 seconds? a hint lights up the start of a word). Challenge a friend with a link to the same board (no server involved: the link holds the board and your score). Multiplayer: private rooms on your own phones, with emoji reactions between rounds. Leaderboards.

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

Leaderboards live in the same server: a second Durable Object (`Leaderboard`) with a small SQLite
table. Daily has one board per day (first score counts); Classic and Survival have an all-time board
per setup (best score counts). Rounds with friends count on the Classic board, without the double
points for unique words. Nothing is sent until a player joins from the results screen, and
scores are reported by the phone, so they are not tamper-proof. Deploying with `npm run deploy` adds it
(it is a new migration, `v2`, in `server/wrangler.jsonc`).
