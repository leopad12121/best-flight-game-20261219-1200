// Dusk Post — hand-in program (Node 22+, standard library only).
//
// The game itself is the static site in game/ (Canvas 2D, ES modules, no
// network, no assets). This program copies game/ and screenshots/ beside the
// dossier the judge reads and writes dossier.json with the vendored make.fun
// library, under the scorer's caps: at most 4 screenshots of 256 KiB each,
// game/ within 993 entries / 48 MiB, dossier text within 160 KiB.
//
//   node serve.ts                                  # play locally on :8080
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # hand in locally

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`dossier.json written to ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
