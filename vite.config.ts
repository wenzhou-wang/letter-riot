import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import preact from '@preact/preset-vite';
import { defineConfig, type Plugin } from 'vite';

/** Writes the service worker with the list of everything the game needs to run with no signal. */
function offline(): Plugin {
  let out = '';
  return {
    name: 'offline',
    apply: 'build',
    configResolved: (config) => void (out = resolve(config.root, config.build.outDir)),
    closeBundle() {
      // The link preview and licence texts are not part of playing.
      const skip = new Set(['sw.js', 'og.png', 'licenses.txt']);
      const files = readdirSync(out, { recursive: true, encoding: 'utf8' })
        .filter((name) => !skip.has(name) && statSync(join(out, name)).isFile())
        .sort();
      const template = readFileSync('scripts/sw.js', 'utf8');
      const hash = createHash('sha256').update(template);
      for (const name of files) hash.update(name).update(readFileSync(join(out, name)));
      const urls = files.map((name) => (name === 'index.html' ? './' : `./${name.replaceAll('\\', '/')}`));
      writeFileSync(
        join(out, 'sw.js'),
        template.replace("'__VERSION__'", `'${hash.digest('hex').slice(0, 12)}'`).replace('__FILES__', JSON.stringify(urls)),
      );
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [preact(), offline()],
});
