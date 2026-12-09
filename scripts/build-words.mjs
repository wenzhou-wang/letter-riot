// Builds the word lists served to the game.
//   words.txt  - accepted words: CEL, the Common English Lexicon (data/cel.txt, MIT,
//                https://github.com/Fj00/CEL at commit 5836e95), minus the blocks below
//   common.txt - everyday words (SCOWL up to size 35), shown first under "missed"
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const scowl = createRequire(import.meta.url)('wordlist-english');

// Words to add on top of CEL.
const EXTRA = [];
// Dialect spellings.
const NOT_WORDS = ['fer', 'tho'];
// Slurs, ROT13-encoded to keep them out of plain sight.
const SLURS = 'avttre avttref avttn avttnf snt sntf sntthf sntthfrf snttbg snttbgf snttl xvxr xvxrf fcvp fcvpf jbc jbcf jbt jbtf qntb qntbf qntbrf lvq lvqf tbbx tbbxf genaal genaavrf fcnm fcnmmrq qnexl qnexvrf qnexvr pbba pbbaf arteb artebrf tlc tlcf tlccrq tlccvat jrgonpx jrgonpxf enturnq enturnqf ornare ornaref ubzb ubzbf'
  .replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 97 + 13) % 26) + 97))
  .split(' ');
const blocked = new Set([...NOT_WORDS, ...SLURS]);

const playable = (w) => /^[a-z]{3,16}$/.test(w) && !blocked.has(w);

const cel = readFileSync(new URL('../data/cel.txt', import.meta.url), 'utf8').split(/\s+/);
const words = [...new Set([...cel, ...EXTRA])].filter(playable).sort();
const accepted = new Set(words);
const everyday = [10, 20, 35].flatMap((size) =>
  ['english', 'english/american', 'english/british'].flatMap((set) => scowl[`${set}/${size}`] ?? []),
);
const common = [...new Set(everyday)].filter((w) => accepted.has(w)).sort();

const out = (name, list) => writeFileSync(new URL(`../public/${name}`, import.meta.url), list.join('\n'));
out('words.txt', words);
out('common.txt', common);
console.log(`words: ${words.length}, common: ${common.length}`);

// licenses.txt - notices for what the site redistributes.
const notices = ['wordlist-english', '@fontsource-variable/montserrat', 'preact'].map((name) => {
  const dir = new URL(`../node_modules/${name}/`, import.meta.url);
  const files = readdirSync(dir).filter((f) => /^(licen[sc]e|copyright|readme)/i.test(f));
  const license = files.filter((f) => !/^readme/i.test(f));
  const text = (license.length ? license : files).map((f) => readFileSync(new URL(f, dir), 'utf8'));
  return `===== ${name} =====\n\n${text.join('\n')}`;
});
notices.unshift(`===== CEL (Common English Lexicon) =====\n\n${readFileSync(new URL('../data/CEL-LICENSE.md', import.meta.url), 'utf8')}`);
writeFileSync(new URL('../public/licenses.txt', import.meta.url), notices.join('\n\n'));
