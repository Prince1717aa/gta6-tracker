// Prepara l'immagine della mappa per l'app.
//
// Cerca UNA immagine (jpg, jpeg, png, webp) in public/map/ e la divide in
// "tile" (quadratini da 256x256 px) dentro public/map/tiles/, così lo zoom
// su iPhone resta fluido anche con immagini enormi.
// Scrive poi public/map/map-info.json, che l'app legge all'avvio.
//
// Uso:
//   npm run mappa           -> rigenera sempre le tile
//   node scripts/mappa.mjs --se-serve  -> rigenera solo se l'immagine è cambiata
//
// Se le tile non si possono creare, l'app usa l'immagine intera (fallback).

import { createHash } from 'node:crypto';
import { createReadStream, existsSync } from 'node:fs';
import { readdir, readFile, rm, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const radice = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cartellaMappa = path.join(radice, 'public', 'map');
const cartellaTile = path.join(cartellaMappa, 'tiles');
const fileInfo = path.join(cartellaMappa, 'map-info.json');
const TILE = 256;
const ESTENSIONI = ['.jpg', '.jpeg', '.png', '.webp'];

const soloSeServe = process.argv.includes('--se-serve');

function hashFile(file) {
  return new Promise((resolve, reject) => {
    const h = createHash('sha1');
    createReadStream(file)
      .on('data', (d) => h.update(d))
      .on('end', () => resolve(h.digest('hex')))
      .on('error', reject);
  });
}

async function main() {
  await mkdir(cartellaMappa, { recursive: true });
  const file = (await readdir(cartellaMappa, { withFileTypes: true }))
    .filter((d) => d.isFile() && ESTENSIONI.includes(path.extname(d.name).toLowerCase()))
    .map((d) => d.name)
    .sort();

  if (file.length === 0) {
    console.log('ℹ️  Mappa: nessuna immagine in public/map/. L\'app mostrerà una griglia vuota.');
    if (existsSync(fileInfo)) await rm(fileInfo);
    if (existsSync(cartellaTile)) await rm(cartellaTile, { recursive: true, force: true });
    return;
  }
  if (file.length > 1) {
    console.warn(`⚠️  Mappa: trovate ${file.length} immagini in public/map/ (${file.join(', ')}). Uso "${file[0]}". Lasciane una sola.`);
  }

  const nome = file[0];
  const percorso = path.join(cartellaMappa, nome);
  const hash = await hashFile(percorso);

  if (soloSeServe && existsSync(fileInfo)) {
    try {
      const info = JSON.parse(await readFile(fileInfo, 'utf8'));
      if (info.hash === hash && info.immagine === nome &&
          (info.modalita !== 'tile' || existsSync(path.join(cartellaTile, '0', '0', '0.webp')))) {
        console.log(`✅ Mappa: "${nome}" già pronta (${info.larghezza}×${info.altezza}).`);
        return;
      }
    } catch { /* rigenera */ }
  }

  let sharp;
  try {
    sharp = (await import('sharp')).default;
  } catch {
    console.warn('⚠️  Mappa: "sharp" non disponibile, uso l\'immagine intera (fallback).');
  }

  let larghezza, altezza;
  if (sharp) {
    const meta = await sharp(percorso, { limitInputPixels: false }).metadata();
    larghezza = meta.autoOrient?.width ?? meta.width;
    altezza = meta.autoOrient?.height ?? meta.height;
  } else {
    throw new Error('Impossibile leggere le dimensioni dell\'immagine senza "sharp". Esegui "npm install".');
  }

  const zoomMax = Math.max(0, Math.ceil(Math.log2(Math.max(larghezza, altezza) / TILE)));
  const info = {
    immagine: nome,
    larghezza,
    altezza,
    hash,
    modalita: 'immagine',
    dimensioneTile: TILE,
    zoomMax,
    creato_il: new Date().toISOString(),
  };

  try {
    console.log(`🧩 Mappa: creo le tile per "${nome}" (${larghezza}×${altezza}, ${zoomMax + 1} livelli di zoom)…`);
    const inizio = Date.now();
    if (existsSync(cartellaTile)) await rm(cartellaTile, { recursive: true, force: true });
    await sharp(percorso, { limitInputPixels: false })
      .autoOrient()
      .webp({ quality: 82 })
      .tile({ size: TILE, layout: 'google', background: '#0b0d12' })
      .toFile(cartellaTile);
    info.modalita = 'tile';
    // file di servizio creato da libvips: non serve
    for (const f of [path.join(cartellaMappa, 'vips-properties.xml'), path.join(cartellaTile, 'vips-properties.xml')]) {
      if (existsSync(f)) await rm(f);
    }
    console.log(`✅ Mappa: tile pronte in ${((Date.now() - inizio) / 1000).toFixed(1)} s.`);
  } catch (e) {
    console.warn('⚠️  Mappa: creazione tile fallita, uso l\'immagine intera (fallback).', e.message);
  }

  await writeFile(fileInfo, JSON.stringify(info, null, 2) + '\n');
}

main().catch((e) => {
  console.error('❌ Mappa:', e.message);
  process.exit(1);
});
