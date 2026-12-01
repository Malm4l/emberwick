// Emberwick's hand-in program (Node 22.18+, standard library only). The game is the static folder
// game/ beside this file; this program rebuilds /output from scratch: game/ and screenshots/ copied
// over, then dossier.json written by the vendored make.fun writer, which is the summary the judge
// reads. It refuses before writing if the folder is not shippable, so a local run is the whole test.
//
// Locally:  MAKEFUN_OUTPUT_DIR=out node main.ts     (in the scorer's container: /output)
// Play it:  node serve.ts --port 8181

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** The scorer's caps (reference/gate.json): refuse here what it would refuse there. */
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function die(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

const gameDir = join(here, 'game');
const shotsDir = join(here, 'screenshots');
if (!existsSync(join(gameDir, 'index.html'))) die('game/index.html is missing: it is the page a browser opens');
if (!existsSync(shotsDir)) die('screenshots/ is missing: the entry hands in 3 or 4 real renders');

const shots = readdirSync(shotsDir, { withFileTypes: true })
  .filter((e) => e.isFile() && !e.name.startsWith('.'))
  .map((e) => e.name)
  .sort();
if (shots.length < 3 || shots.length > 3 + 1) die(`screenshots/ holds ${shots.length} files: an entry hands in 3 or 4`);
for (const name of shots) {
  // the hand-in reads these as images: a stray .txt or .psd in here would ride along and fail
  if (!/\.(png|jpe?g)$/i.test(name)) die(`screenshots/${name} is not a PNG or a JPEG`);
  const size = statSync(join(shotsDir, name)).size;
  if (size > 262144) die(`screenshots/${name} is ${size} bytes, over the 262144 one image may be`);
}

// A clean output: a stale fifth screenshot or a removed module must not ride along into the dossier.
for (const name of ['game', 'screenshots']) rmSync(join(out, name), { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(gameDir, join(out, 'game'), { recursive: true });
cpSync(shotsDir, join(out, 'screenshots'), { recursive: true });

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  const files = readdirSync(join(out, 'game'), { recursive: true }).length;
  console.log(`Emberwick: ${files} entries under game/, ${shots.length} screenshots, dossier ${dossier.length} bytes`);
} catch (err) {
  if (err instanceof DossierError) die(`the dossier was refused: ${err.message}`);
  throw err;
}
