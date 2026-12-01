// Tipi dei dati usati dall'app.

export interface Gruppo {
  id: string;
  nome: string;
  icona: string;
  colore: string;
  /** "cerchio" (default) o "quadrato": forma dei pin di questo gruppo */
  forma?: 'cerchio' | 'quadrato';
}

export interface Categoria {
  id: string;
  nome: string;
  gruppo: string;
  icona: string;
  colore: string;
}

export interface FileCategorie {
  gruppi: Gruppo[];
  categorie: Categoria[];
}

/** Un punto sulla mappa, esattamente come in data/points.json */
export interface Punto {
  id: string;
  nome: string;
  categoria: string;
  /** coordinata orizzontale normalizzata: 0 = bordo sinistro, 1 = bordo destro */
  x: number;
  /** coordinata verticale normalizzata: 0 = bordo in alto, 1 = bordo in basso */
  y: number;
  descrizione?: string;
  requisiti?: string;
  ricompensa?: string;
  fonti?: string[];
  tag?: string[];
  screenshot?: string;
  aggiunto_il?: string;
}

/** Progresso personale su un punto (salvato SEPARATAMENTE dai punti) */
export interface Progresso {
  completata: boolean;
  completata_il?: string;
  note?: string;
  aggiornato_il: string;
}

export type MappaProgressi = Record<string, Progresso>;

/** Modifiche fatte dall'app (salvate nel browser) */
export interface PuntiLocali {
  /** punti nuovi creati nell'app */
  nuovi: Punto[];
  /** modifiche a punti ufficiali (id -> punto completo modificato) */
  modificati: Record<string, Punto>;
  /** id di punti ufficiali eliminati nell'app */
  eliminati: string[];
}

export interface Problema {
  id?: string;
  nome?: string;
  messaggio: string;
}

export interface MapInfo {
  immagine: string;
  larghezza: number;
  altezza: number;
  modalita: 'tile' | 'immagine';
  dimensioneTile: number;
  zoomMax: number;
  hash?: string;
}
