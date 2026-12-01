// Controlla data/categories.json e data/points.json prima della pubblicazione.
// Errori gravi (JSON non leggibile, id duplicati) fermano la pubblicazione;
// gli altri problemi vengono solo segnalati.
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validaCategorie, validaPunti } from '../src/validazione.ts';

const radice = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function leggi(nome) {
  const testo = await readFile(path.join(radice, 'data', nome), 'utf8');
  try {
    return JSON.parse(testo);
  } catch (e) {
    console.error(`❌ data/${nome} non è un JSON valido: ${e.message}`);
    console.error('   Controlla virgole, virgolette e parentesi (puoi incollarlo su https://jsonlint.com).');
    process.exit(1);
  }
}

const cat = validaCategorie(await leggi('categories.json'));
const ids = new Set(cat.categorie.categorie.map((c) => c.id));
const grezzi = await leggi('points.json');
const pt = validaPunti(grezzi, ids);
const problemi = [...cat.problemi, ...pt.problemi];

for (const p of problemi) console.warn('⚠️ ', p.messaggio);
console.log(`✅ Dati: ${cat.categorie.categorie.length} categorie, ${pt.punti.length} punti validi su ${Array.isArray(grezzi) ? grezzi.length : 0}.`);
if (problemi.some((p) => p.messaggio.includes('duplicato') || p.messaggio.includes('non ha "id"'))) {
  console.error('❌ Correggi gli id mancanti o duplicati prima di pubblicare.');
  process.exit(1);
}
