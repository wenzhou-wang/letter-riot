// Builds the word lists served to the game from open-licensed npm packages.
//   words.txt  - accepted words: SCOWL up to size 50 (American + British), which are
//                also in the Letterpress list (that drops names and abbreviations)
//   common.txt - everyday words (SCOWL up to size 35), shown first under "missed"
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const letterpress = new Set(require('an-array-of-english-words'));
const scowl = require('wordlist-english');

// Real words the two sources don't agree on.
const EXTRA = ['app', 'emoji', 'emojis', 'selfie', 'selfies', 'trove', 'troves', 'vlog', 'vlogs'];
// Dialect spellings and odd plurals.
const NOT_WORDS = ['fer', 'hes', 'mes', 'mys', 'tho'];
// Slurs, ROT13-encoded to keep them out of plain sight.
const SLURS = 'avttre avttref avttn avttnf snt sntf sntthf sntthfrf snttbg snttbgf snttl xvxr xvxrf fcvp fcvpf jbc jbcf jbt jbtf qntb qntbf qntbrf lvq lvqf tbbx tbbxf genaal genaavrf fcnm fcnmmrq qnexl qnexvrf qnexvr pbba pbbaf arteb artebrf tlc tlcf tlccrq tlccvat jrgonpx jrgonpxf enturnq enturnqf ornare ornaref'
  .replace(/[a-z]/g, (c) => String.fromCharCode(((c.charCodeAt(0) - 97 + 13) % 26) + 97))
  .split(' ');
const blocked = new Set([...NOT_WORDS, ...SLURS]);

const upToSize = (max) =>
  [10, 20, 35, 40, 50]
    .filter((size) => size <= max)
    .flatMap((size) => ['english', 'english/american', 'english/british'].flatMap((set) => scowl[`${set}/${size}`] ?? []));

const playable = (w) => /^[a-z]{3,16}$/.test(w) && !blocked.has(w);

const words = [...new Set([...upToSize(50).filter((w) => letterpress.has(w)), ...EXTRA])].filter(playable).sort();
const accepted = new Set(words);
const common = [...new Set(upToSize(35))].filter((w) => accepted.has(w)).sort();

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
