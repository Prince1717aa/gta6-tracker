// Controllo dei dati: usato sia dall'app (all'avvio) sia da "npm run controlla".
// Non va mai in crash: restituisce i punti validi e l'elenco dei problemi.

import type { FileCategorie, Punto, Problema } from './tipi.ts';

const COLORE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function validaCategorie(dati: unknown): { categorie: FileCategorie; problemi: Problema[] } {
  const problemi: Problema[] = [];
  const out: FileCategorie = { gruppi: [], categorie: [] };
  const d = (dati ?? {}) as Partial<FileCategorie>;
  if (!Array.isArray(d.gruppi)) problemi.push({ messaggio: 'categories.json: manca l\'elenco "gruppi".' });
  if (!Array.isArray(d.categorie)) problemi.push({ messaggio: 'categories.json: manca l\'elenco "categorie".' });

  const idGruppi = new Set<string>();
  for (const g of Array.isArray(d.gruppi) ? d.gruppi : []) {
    if (!g || typeof g.id !== 'string' || !g.id) {
      problemi.push({ messaggio: 'categories.json: un gruppo non ha "id".' });
      continue;
    }
    idGruppi.add(g.id);
    out.gruppi.push({
      id: g.id,
      nome: String(g.nome ?? g.id),
      icona: String(g.icona ?? '📍'),
      colore: COLORE.test(String(g.colore)) ? g.colore : '#94a3b8',
      forma: g.forma === 'quadrato' ? 'quadrato' : 'cerchio',
    });
  }

  const idCategorie = new Set<string>();
  for (const c of Array.isArray(d.categorie) ? d.categorie : []) {
    if (!c || typeof c.id !== 'string' || !c.id) {
      problemi.push({ messaggio: 'categories.json: una categoria non ha "id".' });
      continue;
    }
    if (idCategorie.has(c.id)) {
      problemi.push({ id: c.id, messaggio: `categories.json: id categoria duplicato "${c.id}".` });
      continue;
    }
    idCategorie.add(c.id);
    let gruppo = String(c.gruppo ?? '');
    if (!idGruppi.has(gruppo)) {
      problemi.push({ id: c.id, nome: c.nome, messaggio: `Categoria "${c.nome ?? c.id}": gruppo "${gruppo}" inesistente.` });
      gruppo = out.gruppi[0]?.id ?? 'attivita';
      if (!idGruppi.has(gruppo)) {
        idGruppi.add(gruppo);
        out.gruppi.push({ id: gruppo, nome: 'Altro', icona: '📍', colore: '#94a3b8', forma: 'cerchio' });
      }
    }
    if (!COLORE.test(String(c.colore))) {
      problemi.push({ id: c.id, nome: c.nome, messaggio: `Categoria "${c.nome ?? c.id}": colore "${c.colore}" non valido (usa es. "#ff0000").` });
    }
    out.categorie.push({
      id: c.id,
      nome: String(c.nome ?? c.id),
      gruppo,
      icona: String(c.icona ?? '📍'),
      colore: COLORE.test(String(c.colore)) ? c.colore : '#94a3b8',
    });
  }
  return { categorie: out, problemi };
}

const testo = (v: unknown) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const lista = (v: unknown) =>
  Array.isArray(v) ? v.map((s) => testo(s).trim()).filter(Boolean) : typeof v === 'string' && v.trim() ? [v.trim()] : [];

/** Normalizza un punto (campi mancanti -> vuoti). Non controlla la validità. */
export function normalizzaPunto(p: any): Punto {
  return {
    id: testo(p?.id).trim(),
    nome: testo(p?.nome).trim(),
    categoria: testo(p?.categoria).trim(),
    x: typeof p?.x === 'number' ? p.x : Number(p?.x),
    y: typeof p?.y === 'number' ? p.y : Number(p?.y),
    descrizione: testo(p?.descrizione),
    requisiti: testo(p?.requisiti),
    ricompensa: testo(p?.ricompensa),
    fonti: lista(p?.fonti),
    tag: lista(p?.tag),
    screenshot: testo(p?.screenshot),
    aggiunto_il: testo(p?.aggiunto_il),
  };
}

/** Controlla i punti: restituisce solo quelli validi + i problemi trovati. */
export function validaPunti(
  dati: unknown,
  idCategorie: Set<string>,
  origine = 'points.json',
): { punti: Punto[]; problemi: Problema[] } {
  const problemi: Problema[] = [];
  const punti: Punto[] = [];
  if (!Array.isArray(dati)) {
    problemi.push({ messaggio: `${origine}: il file deve contenere un elenco [ ... ] di punti.` });
    return { punti, problemi };
  }
  const visti = new Set<string>();
  dati.forEach((grezzo, i) => {
    const p = normalizzaPunto(grezzo);
    const chi = p.nome ? `"${p.nome}"` : `n. ${i + 1}`;
    if (!p.id) {
      problemi.push({ nome: p.nome, messaggio: `${origine}: il punto ${chi} non ha "id": ignorato.` });
      return;
    }
    if (visti.has(p.id)) {
      problemi.push({ id: p.id, nome: p.nome, messaggio: `${origine}: id "${p.id}" duplicato (punto ${chi}): ignorato.` });
      return;
    }
    visti.add(p.id);
    if (!p.nome) p.nome = p.id;
    if (!idCategorie.has(p.categoria)) {
      problemi.push({ id: p.id, nome: p.nome, messaggio: `${origine}: il punto ${chi} ha una categoria inesistente ("${p.categoria}"): nascosto.` });
      return;
    }
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1) {
      problemi.push({ id: p.id, nome: p.nome, messaggio: `${origine}: il punto ${chi} ha coordinate fuori dalla mappa (x=${p.x}, y=${p.y}; devono stare tra 0 e 1): nascosto.` });
      return;
    }
    punti.push(p);
  });
  return { punti, problemi };
}
