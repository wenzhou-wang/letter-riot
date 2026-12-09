// Builds the word lists served to the game from open-licensed npm packages.
//   words.txt  - every accepted word (Letterpress list, MIT)
//   common.txt - everyday words (SCOWL levels <= 35), used for "words you missed"
import { createRequire } from 'node:module';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const all = require('an-array-of-english-words');
const scowl = require('wordlist-english');

const playable = (w) => /^[a-z]{3,16}$/.test(w);

const words = all.filter(playable).sort();
const accepted = new Set(words);
const common = [
  ...new Set(
    [10, 20, 35]
      .flatMap((level) => [...scowl[`english/${level}`], ...scowl[`english/american/${level}`] ?? []])
      .filter((w) => accepted.has(w)),
  ),
].sort();

const out = (name, list) => writeFileSync(new URL(`../public/${name}`, import.meta.url), list.join('\n'));
out('words.txt', words);
out('common.txt', common);
console.log(`words: ${words.length}, common: ${common.length}`);

// licenses.txt - notices for what the site redistributes.
const notices = ['an-array-of-english-words', 'wordlist-english', '@fontsource-variable/montserrat', 'preact'].map((name) => {
  const dir = new URL(`../node_modules/${name}/`, import.meta.url);
  const files = readdirSync(dir).filter((f) => /^(licen[sc]e|copyright|readme)/i.test(f));
  const license = files.filter((f) => !/^readme/i.test(f));
  const text = (license.length ? license : files).map((f) => readFileSync(new URL(f, dir), 'utf8'));
  return `===== ${name} =====\n\n${text.join('\n')}`;
});
writeFileSync(new URL('../public/licenses.txt', import.meta.url), notices.join('\n\n'));
