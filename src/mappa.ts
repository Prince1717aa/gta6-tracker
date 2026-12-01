// La mappa: Leaflet con CRS.Simple (coordinate in pixel sull'immagine).
// I punti sono salvati con coordinate normalizzate 0–1, convertite qui in pixel:
// se cambi l'immagine (stessa inquadratura, risoluzione diversa) i punti restano al loro posto.

import L from './leaflet-globale.ts';
import 'leaflet.markercluster';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import type { MapInfo, Punto } from './tipi.ts';
import { store } from './store.ts';
import { esc } from './util.ts';

const BASE = import.meta.env.BASE_URL;

export interface EventiMappa {
  tocco: (id: string) => void;
  pressioneLunga: (x: number, y: number) => void;
  spostato: (id: string, x: number, y: number) => void;
  toccoVuoto: () => void;
}

export class Mappa {
  map!: L.Map;
  info!: MapInfo;
  senzaImmagine = false;
  private bounds!: L.LatLngBounds;
  private cluster!: L.MarkerClusterGroup;
  private marker = new Map<string, L.Marker>();
  private selezionato: string | null = null;
  private evidenza: L.Layer | null = null;

  constructor(private el: HTMLElement, private eventi: EventiMappa) {}

  async init() {
    this.info = await caricaInfo();
    this.senzaImmagine = !this.info.immagine;
    const { larghezza: w, altezza: h, zoomMax } = this.info;

    this.map = L.map(this.el, {
      crs: L.CRS.Simple,
      zoomControl: false,
      attributionControl: false,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      wheelPxPerZoomLevel: 90,
      maxZoom: zoomMax + 2,
      minZoom: -6,
      maxBoundsViscosity: 0.8,
      tapHold: true,
      bounceAtZoomLimits: false,
    } as L.MapOptions);
    if (!matchMedia('(pointer: coarse)').matches) L.control.zoom({ position: 'bottomleft' }).addTo(this.map);

    this.bounds = L.latLngBounds(this.map.unproject([0, h], zoomMax), this.map.unproject([w, 0], zoomMax));

    if (this.info.modalita === 'tile') {
      L.tileLayer(`${BASE}map/tiles/{z}/{y}/{x}.webp?v=${(this.info.hash ?? '').slice(0, 8)}`, {
        bounds: this.bounds,
        tileSize: this.info.dimensioneTile,
        minZoom: -6,
        maxZoom: zoomMax + 2,
        minNativeZoom: 0,
        maxNativeZoom: zoomMax,
        noWrap: true,
        keepBuffer: 3,
        className: 'strato-mappa',
      }).addTo(this.map);
    } else {
      const src = this.senzaImmagine ? grigliaSegnaposto(w, h) : `${BASE}map/${encodeURI(this.info.immagine)}?v=${(this.info.hash ?? '').slice(0, 8)}`;
      L.imageOverlay(src, this.bounds, { className: 'strato-mappa' }).addTo(this.map);
    }

    this.map.setMaxBounds(this.bounds.pad(0.25));
    this.adattaZoomMinimo();
    this.ricentra(false);
    this.map.on('resize', () => this.adattaZoomMinimo());

    this.cluster = this.nuovoCluster();
    this.map.addLayer(this.cluster);

    this.map.on('contextmenu', (e: L.LeafletMouseEvent) => {
      if (!store.modifica) return;
      const { x, y } = this.normalizza(e.latlng);
      if (x < 0 || x > 1 || y < 0 || y > 1) return;
      this.eventi.pressioneLunga(x, y);
    });
    this.map.on('click', () => this.eventi.toccoVuoto());
  }

  private adattaZoomMinimo() {
    const z = this.map.getBoundsZoom(this.bounds, false);
    // deve essere un numero intero: il clustering non gestisce bene uno zoom minimo frazionario
    this.map.setMinZoom(Math.floor(z - 0.25));
  }

  ricentra(anima = true) {
    this.map.fitBounds(this.bounds, { animate: anima, padding: [8, 8] });
  }

  /** da coordinate normalizzate (0–1) a coordinate della mappa */
  latLng(x: number, y: number) {
    return this.map.unproject([x * this.info.larghezza, y * this.info.altezza], this.info.zoomMax);
  }

  /** da coordinate della mappa a normalizzate (0–1) */
  normalizza(ll: L.LatLng) {
    const p = this.map.project(ll, this.info.zoomMax);
    return { x: p.x / this.info.larghezza, y: p.y / this.info.altezza };
  }

  centroNormalizzato() {
    return this.normalizza(this.map.getCenter());
  }

  /** Gruppo che raggruppa i pin vicini (clustering) */
  private nuovoCluster() {
    const zoomMax = this.info.zoomMax;
    return L.markerClusterGroup({
      maxClusterRadius: (z: number) => (z >= zoomMax ? 20 : 48),
      showCoverageOnHover: false,
      spiderfyOnMaxZoom: true,
      iconCreateFunction: (c) => L.divIcon({
        html: `<div class="cluster"><span>${c.getChildCount()}</span></div>`,
        className: 'cluster-wrap',
        iconSize: [44, 44],
      }),
    });
  }

  disegna(punti: Punto[]) {
    // ricreare il gruppo è più affidabile di svuotarlo (zoom frazionari su iPhone)
    this.map.removeLayer(this.cluster);
    this.cluster = this.nuovoCluster();
    this.marker.clear();
    const nuovi: L.Marker[] = [];
    for (const p of punti) {
      const m = L.marker(this.latLng(p.x, p.y), {
        icon: this.icona(p),
        draggable: store.modifica,
        keyboard: true,
        title: p.nome,
        riseOnHover: true,
      });
      m.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        this.eventi.tocco(p.id);
      });
      m.on('dragend', () => {
        const { x, y } = this.normalizza(m.getLatLng());
        this.eventi.spostato(p.id, Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y)));
      });
      this.marker.set(p.id, m);
      nuovi.push(m);
    }
    this.cluster.addLayers(nuovi);
    this.map.addLayer(this.cluster);
  }

  private icona(p: Punto) {
    const c = store.catPerId.get(p.categoria)!;
    const g = store.gruppoPerId.get(c.gruppo);
    const classi = ['pin', g?.forma === 'quadrato' ? 'quadrato' : 'cerchio'];
    if (store.completata(p.id)) classi.push('fatta');
    if (p.id === this.selezionato) classi.push('selezionato');
    if (store.modifica) classi.push('trascinabile');
    return L.divIcon({
      html: `<div class="${classi.join(' ')}" style="--c:${esc(c.colore)}"><span>${esc(c.icona)}</span></div>`,
      className: 'pin-wrap',
      iconSize: [40, 40],
      iconAnchor: [20, 20],
    });
  }

  seleziona(id: string | null) {
    const vecchio = this.selezionato;
    this.selezionato = id;
    for (const i of [vecchio, id]) {
      if (!i) continue;
      const m = this.marker.get(i);
      const p = store.puntoPerId.get(i);
      if (m && p) m.setIcon(this.icona(p));
    }
  }

  /** Centra la mappa su un punto (anche se è nascosto dai filtri) */
  vaiA(p: Punto) {
    const m = this.marker.get(p.id);
    const zoom = Math.max(this.map.getZoom(), this.info.zoomMax - 1);
    this.map.invalidateSize();
    if (m) {
      this.cluster.zoomToShowLayer(m, () => this.map.setView(m.getLatLng(), Math.max(this.map.getZoom(), zoom)));
    } else {
      this.map.setView(this.latLng(p.x, p.y), zoom);
    }
    if (this.evidenza) this.evidenza.remove();
    const cerchio = L.circleMarker(this.latLng(p.x, p.y), { radius: 28, className: 'evidenza', interactive: false });
    this.evidenza = cerchio.addTo(this.map);
    setTimeout(() => { if (this.evidenza === cerchio) { cerchio.remove(); this.evidenza = null; } }, 2500);
  }

  /** Elenco di tutti gli URL delle tile (per scaricare la mappa offline) */
  urlTile(): string[] {
    if (this.info.modalita !== 'tile') {
      return this.senzaImmagine ? [] : [`${BASE}map/${encodeURI(this.info.immagine)}?v=${(this.info.hash ?? '').slice(0, 8)}`];
    }
    const out: string[] = [];
    const { larghezza: w, altezza: h, zoomMax, dimensioneTile: t } = this.info;
    const v = (this.info.hash ?? '').slice(0, 8);
    for (let z = 0; z <= zoomMax; z++) {
      const s = 2 ** (z - zoomMax);
      const nx = Math.ceil((w * s) / t);
      const ny = Math.ceil((h * s) / t);
      for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) out.push(`${BASE}map/tiles/${z}/${y}/${x}.webp?v=${v}`);
    }
    return out;
  }
}

async function caricaInfo(): Promise<MapInfo> {
  try {
    const r = await fetch(`${BASE}map/map-info.json`, { cache: 'no-cache' });
    if (r.ok) {
      const i = (await r.json()) as MapInfo;
      if (i.larghezza > 0 && i.altezza > 0) return i;
    }
  } catch { /* nessuna mappa */ }
  // Nessuna immagine: griglia vuota quadrata
  return { immagine: '', larghezza: 2048, altezza: 2048, modalita: 'immagine', dimensioneTile: 256, zoomMax: 3 };
}

/** Griglia neutra mostrata quando non è stata caricata nessuna immagine */
function grigliaSegnaposto(w: number, h: number) {
  const linee: string[] = [];
  for (let i = 0; i <= 16; i++) {
    const x = (w / 16) * i;
    const y = (h / 16) * i;
    linee.push(`<line x1="${x}" y1="0" x2="${x}" y2="${h}"/><line x1="0" y1="${y}" x2="${w}" y2="${y}"/>`);
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<rect width="100%" height="100%" fill="#12151d"/><g stroke="#262b38" stroke-width="3">${linee.join('')}</g>
<text x="50%" y="47%" fill="#5b6478" font-family="sans-serif" font-size="72" text-anchor="middle">Nessuna immagine della mappa</text>
<text x="50%" y="53%" fill="#5b6478" font-family="sans-serif" font-size="48" text-anchor="middle">Metti la tua immagine in public/map/ (vedi README)</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}
