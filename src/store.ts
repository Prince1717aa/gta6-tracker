// Stato dell'app: punti (ufficiali + locali), progressi, filtri.
// I PROGRESSI sono salvati separatamente dai punti, legati solo all'id del punto:
// aggiornare data/points.json non li tocca mai.

import categorieGrezze from '../data/categories.json';
import puntiGrezzi from '../data/points.json';
import * as db from './db.ts';
import type { Categoria, FileCategorie, Gruppo, MappaProgressi, Problema, Progresso, Punto, PuntiLocali } from './tipi.ts';
import { normalizzaPunto, validaCategorie, validaPunti } from './validazione.ts';
import { normalizzaTesto, oggiISO } from './util.ts';

export type Origine = 'ufficiale' | 'modificato' | 'nuovo';

export interface Filtro {
  categorie: Set<string>;
  multipla: boolean;
  mostraCompletate: boolean;
  ricerca: string;
}

const CHIAVE_FILTRO = 'gta6-filtro';

class Store {
  categorie!: FileCategorie;
  catPerId = new Map<string, Categoria>();
  gruppoPerId = new Map<string, Gruppo>();
  ufficiali: Punto[] = [];
  locali: PuntiLocali = { nuovi: [], modificati: {}, eliminati: [] };
  punti: Punto[] = [];
  puntoPerId = new Map<string, Punto>();
  progressi: MappaProgressi = {};
  problemi: Problema[] = [];
  problemiLocali: Problema[] = [];
  modifica = false;
  filtro: Filtro = { categorie: new Set(), multipla: false, mostraCompletate: false, ricerca: '' };
  private ascoltatori = new Set<(motivo: string) => void>();

  async init() {
    const c = validaCategorie(categorieGrezze);
    this.categorie = c.categorie;
    this.categorie.gruppi.forEach((g) => this.gruppoPerId.set(g.id, g));
    this.categorie.categorie.forEach((k) => this.catPerId.set(k.id, k));
    const p = validaPunti(puntiGrezzi, new Set(this.catPerId.keys()));
    this.ufficiali = p.punti;
    this.problemi = [...c.problemi, ...p.problemi];

    this.progressi = (await db.leggi<MappaProgressi>('progressi')) ?? {};
    const loc = await db.leggi<PuntiLocali>('puntiLocali');
    this.locali = {
      nuovi: (loc?.nuovi ?? []).map(normalizzaPunto),
      modificati: Object.fromEntries(Object.entries(loc?.modificati ?? {}).map(([k, v]) => [k, normalizzaPunto(v)])),
      eliminati: loc?.eliminati ?? [],
    };
    if (this.pulisciLocaliIntegrati()) await this.salvaLocali();
    this.ricalcola();
    this.caricaFiltro();
    void db.chiediPersistenza();
  }

  /**
   * Se i punti creati/modificati nell'app sono stati integrati in points.json
   * (stesso id e stessi dati), la copia locale non serve più: la togliamo.
   */
  private pulisciLocaliIntegrati(): boolean {
    let cambiato = false;
    const uff = new Map(this.ufficiali.map((p) => [p.id, p]));
    const nuovi = this.locali.nuovi.filter((p) => {
      const u = uff.get(p.id);
      if (!u) return true;
      if (!uguali(u, p)) this.locali.modificati[p.id] = p; // stesso id ma diverso: tienilo come modifica
      return false;
    });
    if (nuovi.length !== this.locali.nuovi.length) { this.locali.nuovi = nuovi; cambiato = true; }
    for (const [id, p] of Object.entries(this.locali.modificati)) {
      const u = uff.get(id);
      if (u && uguali(u, p)) { delete this.locali.modificati[id]; cambiato = true; }
    }
    const el = this.locali.eliminati.filter((id) => uff.has(id));
    if (el.length !== this.locali.eliminati.length) { this.locali.eliminati = el; cambiato = true; }
    return cambiato;
  }

  ricalcola() {
    const eliminati = new Set(this.locali.eliminati);
    const unione: Punto[] = [];
    for (const u of this.ufficiali) {
      if (eliminati.has(u.id)) continue;
      unione.push(this.locali.modificati[u.id] ?? u);
    }
    const idUff = new Set(this.ufficiali.map((p) => p.id));
    unione.push(...this.locali.nuovi.filter((p) => !idUff.has(p.id)));
    // i punti locali potrebbero riferirsi a categorie poi rimosse: li controlliamo
    const v = validaPunti(unione, new Set(this.catPerId.keys()), 'Punti creati/modificati nell\'app');
    this.problemiLocali = v.problemi;
    this.punti = v.punti;
    this.puntoPerId = new Map(this.punti.map((p) => [p.id, p]));
  }

  on(fn: (motivo: string) => void) {
    this.ascoltatori.add(fn);
    return () => this.ascoltatori.delete(fn);
  }

  emetti(motivo: string) {
    this.ascoltatori.forEach((fn) => fn(motivo));
  }

  // ---------- Origine dei punti ----------
  origine(id: string): Origine {
    if (this.locali.nuovi.some((p) => p.id === id)) return 'nuovo';
    if (this.locali.modificati[id]) return 'modificato';
    return 'ufficiale';
  }

  // ---------- Progressi ----------
  completata(id: string) {
    return !!this.progressi[id]?.completata;
  }

  async setCompletata(id: string, valore: boolean) {
    const ora = new Date().toISOString();
    const vecchio = this.progressi[id];
    this.progressi[id] = {
      ...vecchio,
      completata: valore,
      completata_il: valore ? ora : undefined,
      aggiornato_il: ora,
    };
    await this.salvaProgressi();
    this.emetti('progressi');
  }

  async setNota(id: string, note: string) {
    const ora = new Date().toISOString();
    const vecchio: Progresso = this.progressi[id] ?? { completata: false, aggiornato_il: ora };
    this.progressi[id] = { ...vecchio, note, aggiornato_il: ora };
    await this.salvaProgressi();
  }

  private salvaProgressi() {
    return db.scrivi('progressi', this.progressi);
  }

  private salvaLocali() {
    return db.scrivi('puntiLocali', this.locali);
  }

  // ---------- Filtri ----------
  private caricaFiltro() {
    const tutte = new Set(this.catPerId.keys());
    try {
      const f = JSON.parse(localStorage.getItem(CHIAVE_FILTRO) ?? 'null');
      if (f) {
        // le categorie nuove (aggiunte dopo l'ultimo salvataggio) partono visibili
        const note = new Set<string>(f.conosciute ?? []);
        const sel = new Set<string>((f.categorie ?? []).filter((id: string) => tutte.has(id)));
        tutte.forEach((id) => { if (!note.has(id)) sel.add(id); });
        this.filtro = { categorie: sel, multipla: !!f.multipla, mostraCompletate: !!f.mostraCompletate, ricerca: '' };
        return;
      }
    } catch { /* ignora */ }
    this.filtro.categorie = tutte;
  }

  salvaFiltro() {
    try {
      localStorage.setItem(CHIAVE_FILTRO, JSON.stringify({
        categorie: [...this.filtro.categorie],
        conosciute: [...this.catPerId.keys()],
        multipla: this.filtro.multipla,
        mostraCompletate: this.filtro.mostraCompletate,
      }));
    } catch { /* ignora */ }
  }

  setFiltro(parziale: Partial<Filtro>) {
    Object.assign(this.filtro, parziale);
    this.salvaFiltro();
    this.emetti('filtro');
  }

  tutteSelezionate() {
    return this.filtro.categorie.size === this.catPerId.size;
  }

  /** Tocco su una categoria nella barra dei filtri */
  toccaCategoria(id: string) {
    const sel = this.filtro.categorie;
    if (this.filtro.multipla) {
      if (sel.has(id)) sel.delete(id); else sel.add(id);
    } else if (sel.size === 1 && sel.has(id)) {
      this.filtro.categorie = new Set(this.catPerId.keys()); // secondo tocco: torna a "Tutte"
    } else {
      this.filtro.categorie = new Set([id]);
    }
    this.salvaFiltro();
    this.emetti('filtro');
  }

  selezionaTutte() { this.setFiltro({ categorie: new Set(this.catPerId.keys()) }); }
  selezionaNessuna() { this.setFiltro({ categorie: new Set() }); }

  corrispondeRicerca(p: Punto) {
    const q = normalizzaTesto(this.filtro.ricerca.trim());
    if (!q) return true;
    const testo = normalizzaTesto([p.nome, ...(p.tag ?? [])].join(' '));
    return q.split(/\s+/).every((parola) => testo.includes(parola));
  }

  /** Punti da mostrare su mappa e lista con i filtri attuali */
  puntiVisibili(): Punto[] {
    return this.punti.filter((p) =>
      this.filtro.categorie.has(p.categoria) &&
      (this.filtro.mostraCompletate || !this.completata(p.id)) &&
      this.corrispondeRicerca(p),
    );
  }

  puntiCompletati(): Punto[] {
    return this.punti
      .filter((p) => this.completata(p.id))
      .sort((a, b) => (this.progressi[b.id]?.completata_il ?? '').localeCompare(this.progressi[a.id]?.completata_il ?? ''));
  }

  contatori(): Map<string, { totale: number; fatte: number }> {
    const m = new Map<string, { totale: number; fatte: number }>();
    this.catPerId.forEach((_, id) => m.set(id, { totale: 0, fatte: 0 }));
    for (const p of this.punti) {
      const c = m.get(p.categoria)!;
      c.totale++;
      if (this.completata(p.id)) c.fatte++;
    }
    return m;
  }

  // ---------- Modifica punti ----------
  nuovoId(nome: string) {
    const base = normalizzaTesto(nome).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'punto';
    let id: string;
    do id = `${base}-${Math.random().toString(36).slice(2, 6)}`;
    while (this.puntoPerId.has(id) || this.ufficiali.some((p) => p.id === id));
    return id;
  }

  async salvaPunto(p: Punto) {
    const punto = normalizzaPunto(p);
    if (!punto.aggiunto_il) punto.aggiunto_il = oggiISO();
    const ufficiale = this.ufficiali.find((u) => u.id === punto.id);
    if (ufficiale) {
      if (uguali(ufficiale, punto)) delete this.locali.modificati[punto.id];
      else this.locali.modificati[punto.id] = punto;
    } else {
      const i = this.locali.nuovi.findIndex((n) => n.id === punto.id);
      if (i >= 0) this.locali.nuovi[i] = punto; else this.locali.nuovi.push(punto);
    }
    await this.salvaLocali();
    this.ricalcola();
    this.emetti('punti');
  }

  async spostaPunto(id: string, x: number, y: number) {
    const p = this.puntoPerId.get(id);
    if (!p) return;
    await this.salvaPunto({ ...p, x: arrotonda(x), y: arrotonda(y) });
  }

  async eliminaPunto(id: string) {
    this.locali.nuovi = this.locali.nuovi.filter((p) => p.id !== id);
    delete this.locali.modificati[id];
    if (this.ufficiali.some((p) => p.id === id) && !this.locali.eliminati.includes(id)) this.locali.eliminati.push(id);
    await this.salvaLocali();
    this.ricalcola();
    this.emetti('punti');
  }

  /** Annulla tutte le modifiche locali a un punto ufficiale */
  async ripristinaPunto(id: string) {
    delete this.locali.modificati[id];
    this.locali.eliminati = this.locali.eliminati.filter((e) => e !== id);
    await this.salvaLocali();
    this.ricalcola();
    this.emetti('punti');
  }

  numeroModificheLocali() {
    return this.locali.nuovi.length + Object.keys(this.locali.modificati).length + this.locali.eliminati.length;
  }

  // ---------- Esporta / importa ----------
  /** Backup completo: progressi + punti creati/modificati nell'app */
  backup() {
    return {
      app: 'gta6-tracker',
      tipo: 'backup',
      versione: 1,
      esportato_il: new Date().toISOString(),
      progressi: this.progressi,
      puntiLocali: this.locali,
    };
  }

  /** Unisce un backup: per ogni punto vince il progresso modificato più di recente. */
  async importaBackup(dati: any): Promise<string> {
    if (!dati || typeof dati !== 'object') throw new Error('File non valido.');
    let progressi: MappaProgressi | undefined;
    let locali: Partial<PuntiLocali> | undefined;
    if (dati.app === 'gta6-tracker') {
      progressi = dati.progressi;
      locali = dati.puntiLocali;
    } else if (Array.isArray(dati)) {
      // un file in formato points.json: lo importiamo come punti locali
      locali = { nuovi: dati };
    } else {
      throw new Error('Questo file non sembra un backup di GTA VI Tracker.');
    }

    let nProg = 0;
    for (const [id, pr] of Object.entries(progressi ?? {})) {
      if (!pr || typeof pr !== 'object') continue;
      const mio = this.progressi[id];
      if (!mio || (pr.aggiornato_il ?? '') > (mio.aggiornato_il ?? '')) {
        this.progressi[id] = {
          completata: !!pr.completata,
          completata_il: pr.completata ? pr.completata_il : undefined,
          note: typeof pr.note === 'string' ? pr.note : undefined,
          aggiornato_il: pr.aggiornato_il ?? new Date().toISOString(),
        };
        nProg++;
      }
    }

    let nPunti = 0;
    const idUff = new Set(this.ufficiali.map((p) => p.id));
    for (const grezzo of locali?.nuovi ?? []) {
      const p = normalizzaPunto(grezzo);
      if (!p.id) continue;
      if (idUff.has(p.id)) {
        const u = this.ufficiali.find((x) => x.id === p.id)!;
        if (!uguali(u, p)) { this.locali.modificati[p.id] = p; nPunti++; }
        continue;
      }
      const i = this.locali.nuovi.findIndex((n) => n.id === p.id);
      if (i >= 0) this.locali.nuovi[i] = p; else this.locali.nuovi.push(p);
      nPunti++;
    }
    for (const [id, grezzo] of Object.entries(locali?.modificati ?? {})) {
      this.locali.modificati[id] = normalizzaPunto(grezzo);
      nPunti++;
    }
    for (const id of locali?.eliminati ?? []) {
      if (!this.locali.eliminati.includes(id)) { this.locali.eliminati.push(id); nPunti++; }
    }
    this.pulisciLocaliIntegrati();
    await this.salvaProgressi();
    await this.salvaLocali();
    this.ricalcola();
    this.emetti('punti');
    return `Importati ${nProg} progressi e ${nPunti} punti.`;
  }

  /** Punti nel formato di data/points.json */
  esportaPunti(soloLocali: boolean): Punto[] {
    const pulisci = (p: Punto) => normalizzaPunto(p);
    if (soloLocali) {
      return [...Object.values(this.locali.modificati), ...this.locali.nuovi].map(pulisci);
    }
    return this.punti.map(pulisci);
  }
}

function arrotonda(n: number) {
  return Math.round(Math.min(1, Math.max(0, n)) * 1e5) / 1e5;
}

function uguali(a: Punto, b: Punto) {
  return JSON.stringify(normalizzaPunto(a)) === JSON.stringify(normalizzaPunto(b));
}

export const store = new Store();
