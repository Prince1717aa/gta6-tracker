import './style.css';
import { registerSW } from 'virtual:pwa-register';
import { Mappa } from './mappa.ts';
import { store } from './store.ts';
import type { Punto } from './tipi.ts';
import {
  dataFile, esc, formatoData, fotoComeDataUrl, oggiISO, piattaforma, salvaFile, scegliFile, srcImmagine, toast, urlSicuro,
} from './util.ts';

const $ = <T extends HTMLElement = HTMLElement>(sel: string) => document.querySelector(sel) as T;

type Vista = 'mappa' | 'lista' | 'completate' | 'altro';
let vista: Vista = 'mappa';
let schedaAperta: string | null = null;
let mappa: Mappa;
let salvaNotaInSospeso: (() => void) | null = null;

// ======================= Avvio =======================
async function avvia() {
  await store.init();
  mappa = new Mappa($('#mappa'), {
    tocco: (id) => apriScheda(id),
    pressioneLunga: (x, y) => apriModulo(null, { x, y }),
    spostato: async (id, x, y) => {
      await store.spostaPunto(id, x, y);
      toast('📍 Posizione salvata');
    },
    toccoVuoto: () => { if (schedaAperta) chiudiScheda(); },
  });
  await mappa.init();
  if (mappa.senzaImmagine) {
    const a = $('#avviso-mappa');
    a.hidden = false;
    a.innerHTML = 'Nessuna immagine della mappa caricata: vedi il README, sezione “Caricare l’immagine della mappa”. <button class="btn piccolo" id="chiudi-avviso">OK</button>';
    $('#chiudi-avviso').onclick = () => (a.hidden = true);
  }

  collegaEventi();
  (window as unknown as { __app: unknown }).__app = { store, mappa }; // utile per il debug
  store.on((motivo) => aggiorna(motivo));
  aggiorna('avvio');
  if (store.problemi.length + store.problemiLocali.length > 0) {
    toast(`⚠️ ${store.problemi.length + store.problemiLocali.length} problemi nei dati: vedi “Altro”.`, 4500);
  }
  avviaServiceWorker();
}

function aggiorna(motivo: string) {
  renderChips();
  renderBadge();
  if (motivo !== 'nota') mappa.disegna(store.puntiVisibili());
  if (vista === 'lista') renderLista();
  if (vista === 'completate') renderCompletate();
  if (vista === 'altro') renderAltro();
  if (!$('#pannello-filtri').hidden) renderFiltri();
  if (schedaAperta) {
    if (store.puntoPerId.has(schedaAperta)) renderScheda(schedaAperta);
    else chiudiScheda();
  }
  mappa.seleziona(schedaAperta);
}

// ======================= Eventi generali =======================
function collegaEventi() {
  document.querySelectorAll<HTMLButtonElement>('.tab-bar button').forEach((b) => {
    b.onclick = () => mostraVista(b.dataset.vista as Vista);
  });

  let timerCerca = 0;
  $<HTMLInputElement>('#cerca').addEventListener('input', (e) => {
    clearTimeout(timerCerca);
    const v = (e.target as HTMLInputElement).value;
    timerCerca = window.setTimeout(() => store.setFiltro({ ricerca: v }), 150);
  });
  $<HTMLInputElement>('#cerca').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
  });

  $('#chips').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-cat]');
    if (!b) return;
    if (b.dataset.cat === '*') {
      if (store.tutteSelezionate()) store.selezionaNessuna(); else store.selezionaTutte();
    } else store.toccaCategoria(b.dataset.cat!);
  });

  $('#btn-filtri').onclick = () => apriFiltri();
  $('#btn-ricentra').onclick = () => mappa.ricentra();
  $('#btn-aggiungi').onclick = () => apriModulo(null, mappa.centroNormalizzato());
  $('#btn-fine-modifica').onclick = () => setModifica(false);
  $('#velo').onclick = () => {
    if (!$('#modulo').hidden) chiudiFoglio($('#modulo'));
    else if (!$('#pannello-filtri').hidden) chiudiFoglio($('#pannello-filtri'));
  };
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('#modulo').hidden) chiudiFoglio($('#modulo'));
    else if (!$('#pannello-filtri').hidden) chiudiFoglio($('#pannello-filtri'));
    else if (schedaAperta) chiudiScheda();
  });

  // Lista e Completate: tocco su un elemento / sul pulsante di completamento
  for (const sel of ['#vista-lista', '#vista-completate']) {
    $(sel).addEventListener('click', async (e) => {
      const t = e.target as HTMLElement;
      const spunta = t.closest<HTMLElement>('[data-spunta]');
      if (spunta) {
        const id = spunta.dataset.spunta!;
        const nuovo = !store.completata(id);
        await store.setCompletata(id, nuovo);
        toast(nuovo ? '✅ Completata' : '↩️ Completamento annullato');
        return;
      }
      const vai = t.closest<HTMLElement>('[data-vai]');
      if (vai) {
        const p = store.puntoPerId.get(vai.dataset.vai!);
        if (!p) return;
        mostraVista('mappa');
        requestAnimationFrame(() => {
          mappa.vaiA(p);
          apriScheda(p.id);
        });
      }
    });
  }
  $('#vista-completate').addEventListener('change', (e) => {
    const t = e.target as HTMLInputElement;
    if (t.id === 'mostra-completate-2') store.setFiltro({ mostraCompletate: t.checked });
  });
}

function mostraVista(v: Vista) {
  vista = v;
  document.querySelectorAll<HTMLButtonElement>('.tab-bar button').forEach((b) => b.classList.toggle('attivo', b.dataset.vista === v));
  for (const nome of ['mappa', 'lista', 'completate', 'altro'] as Vista[]) {
    const el = $(`#vista-${nome}`);
    el.hidden = nome !== v;
    el.classList.toggle('attiva', nome === v);
  }
  document.body.dataset.vista = v;
  if (v === 'mappa') requestAnimationFrame(() => mappa.map.invalidateSize());
  else if (schedaAperta) chiudiScheda();
  if (v === 'lista') renderLista();
  if (v === 'completate') renderCompletate();
  if (v === 'altro') renderAltro();
}

// ======================= Barra delle categorie =======================
function etichettaContatore(id: string, cont = store.contatori()) {
  const c = cont.get(id)!;
  return `${c.fatte}/${c.totale}`;
}

function renderChips() {
  const cont = store.contatori();
  const sel = store.filtro.categorie;
  const tutte = store.tutteSelezionate();
  let html = `<button data-cat="*" class="chip ${tutte ? 'attivo' : ''}">${tutte ? 'Tutte ✓' : 'Tutte'}</button>`;
  for (const g of store.categorie.gruppi) {
    const cats = store.categorie.categorie.filter((c) => c.gruppo === g.id);
    if (!cats.length) continue;
    html += `<span class="chip-gruppo" style="--c:${esc(g.colore)}">${esc(g.icona)}</span>`;
    for (const c of cats) {
      const n = cont.get(c.id)!;
      const attivo = sel.has(c.id) && !tutte;
      html += `<button data-cat="${esc(c.id)}" class="chip ${attivo ? 'attivo' : ''} ${n.totale === 0 ? 'vuoto' : ''}" style="--c:${esc(c.colore)}" aria-pressed="${sel.has(c.id)}">
        <span class="chip-icona">${esc(c.icona)}</span>${esc(c.nome)} <span class="conta">${n.fatte}/${n.totale}</span></button>`;
    }
  }
  $('#chips').innerHTML = html;
}

function renderBadge() {
  const b = $('#badge-filtri');
  const n = store.filtro.categorie.size;
  const filtrato = !store.tutteSelezionate() || store.filtro.mostraCompletate;
  b.hidden = !filtrato;
  b.textContent = store.tutteSelezionate() ? '•' : String(n);
}

// ======================= Pannello filtri =======================
function apriFiltri() {
  renderFiltri();
  apriFoglio($('#pannello-filtri'), true);
}

function renderFiltri() {
  const el = $('#pannello-filtri');
  const cont = store.contatori();
  const f = store.filtro;
  let html = `<div class="maniglia"></div>
  <div class="foglio-testa"><h2>Filtri</h2><button class="btn-chiudi" data-chiudi aria-label="Chiudi">✕</button></div>
  <div class="foglio-corpo">
    <label class="riga-switch"><span><b>Selezione multipla</b><small>Toccando una categoria nella barra la aggiungi/togli invece di mostrare solo quella</small></span>
      <input type="checkbox" class="switch" id="f-multipla" ${f.multipla ? 'checked' : ''}></label>
    <label class="riga-switch"><span><b>Mostra completate</b><small>Le missioni completate compaiono in grigio</small></span>
      <input type="checkbox" class="switch" id="f-completate" ${f.mostraCompletate ? 'checked' : ''}></label>
    <div class="riga-bottoni"><button class="btn" id="f-tutte">Tutte</button><button class="btn" id="f-nessuna">Nessuna</button></div>`;
  for (const g of store.categorie.gruppi) {
    const cats = store.categorie.categorie.filter((c) => c.gruppo === g.id);
    if (!cats.length) continue;
    const tuttiSel = cats.every((c) => f.categorie.has(c.id));
    html += `<div class="gruppo-testa" style="--c:${esc(g.colore)}"><span>${esc(g.icona)} ${esc(g.nome)}</span>
      <button class="btn piccolo" data-gruppo="${esc(g.id)}" data-valore="${tuttiSel ? '0' : '1'}">${tuttiSel ? 'Togli tutte' : 'Seleziona tutte'}</button></div>`;
    for (const c of cats) {
      html += `<label class="riga-cat" style="--c:${esc(c.colore)}">
        <input type="checkbox" data-cat="${esc(c.id)}" ${f.categorie.has(c.id) ? 'checked' : ''}>
        <span class="pallino">${esc(c.icona)}</span><span class="nome">${esc(c.nome)}</span>
        <span class="conta">${etichettaContatore(c.id, cont)}</span></label>`;
    }
  }
  html += `<p class="nota">Il contatore indica <b>completate / totali</b>.</p></div>`;
  el.innerHTML = html;
  collegaManiglia(el);
  el.querySelector<HTMLElement>('[data-chiudi]')!.onclick = () => chiudiFoglio(el);
  el.querySelector<HTMLInputElement>('#f-multipla')!.onchange = (e) => store.setFiltro({ multipla: (e.target as HTMLInputElement).checked });
  el.querySelector<HTMLInputElement>('#f-completate')!.onchange = (e) => store.setFiltro({ mostraCompletate: (e.target as HTMLInputElement).checked });
  el.querySelector<HTMLElement>('#f-tutte')!.onclick = () => store.selezionaTutte();
  el.querySelector<HTMLElement>('#f-nessuna')!.onclick = () => store.selezionaNessuna();
  el.querySelectorAll<HTMLInputElement>('input[data-cat]').forEach((i) => {
    i.onchange = () => {
      const s = new Set(store.filtro.categorie);
      if (i.checked) s.add(i.dataset.cat!); else s.delete(i.dataset.cat!);
      store.setFiltro({ categorie: s });
    };
  });
  el.querySelectorAll<HTMLElement>('[data-gruppo]').forEach((b) => {
    b.onclick = () => {
      const s = new Set(store.filtro.categorie);
      store.categorie.categorie.filter((c) => c.gruppo === b.dataset.gruppo).forEach((c) => (b.dataset.valore === '1' ? s.add(c.id) : s.delete(c.id)));
      store.setFiltro({ categorie: s });
    };
  });
}

// ======================= Lista =======================
function rigaPunto(p: Punto, extra = '') {
  const c = store.catPerId.get(p.categoria)!;
  const fatta = store.completata(p.id);
  return `<li class="riga-punto ${fatta ? 'fatta' : ''}">
    <button class="riga-vai" data-vai="${esc(p.id)}">
      <span class="pallino" style="--c:${esc(c.colore)}">${esc(c.icona)}</span>
      <span class="testo"><span class="nome">${esc(p.nome)}</span><small>${esc(c.nome)}${extra}</small></span>
    </button>
    <button class="spunta ${fatta ? 'si' : ''}" data-spunta="${esc(p.id)}" aria-label="${fatta ? 'Annulla completamento' : 'Segna come completata'}">${fatta ? '✓' : ''}</button>
  </li>`;
}

function renderLista() {
  const punti = store.puntiVisibili();
  const el = $('#vista-lista');
  if (!punti.length) {
    el.innerHTML = `<div class="vuoto-msg"><p>Nessun punto con i filtri attuali.</p>
      ${store.filtro.ricerca ? '<p>Prova a cambiare la ricerca.</p>' : ''}
      ${store.filtro.categorie.size === 0 ? '<p>Nessuna categoria selezionata: tocca “Tutte”.</p>' : ''}</div>`;
    return;
  }
  let html = `<p class="sotto-titolo">${punti.length} ${punti.length === 1 ? 'punto' : 'punti'}${store.filtro.mostraCompletate ? ' (completate incluse)' : ''}</p>`;
  for (const c of store.categorie.categorie) {
    const ps = punti.filter((p) => p.categoria === c.id).sort((a, b) => a.nome.localeCompare(b.nome, 'it'));
    if (!ps.length) continue;
    html += `<h3 class="titolo-cat" style="--c:${esc(c.colore)}">${esc(c.icona)} ${esc(c.nome)} <span class="conta">${etichettaContatore(c.id)}</span></h3><ul class="lista">`;
    html += ps.map((p) => rigaPunto(p)).join('');
    html += '</ul>';
  }
  el.innerHTML = html;
}

function renderCompletate() {
  const punti = store.puntiCompletati();
  const el = $('#vista-completate');
  const tot = store.punti.length;
  let html = `<div class="intestazione-vista"><h2>Completate</h2><p class="sotto-titolo">${punti.length} su ${tot} punti</p>
    <label class="riga-switch compatta"><span><b>Mostra completate sulla mappa</b></span>
    <input type="checkbox" class="switch" id="mostra-completate-2" ${store.filtro.mostraCompletate ? 'checked' : ''}></label></div>`;
  if (!punti.length) {
    html += `<div class="vuoto-msg"><p>Ancora niente qui.</p><p>Apri un punto sulla mappa e attiva “Completata”.</p></div>`;
  } else {
    html += '<ul class="lista">' + punti.map((p) => rigaPunto(p, ` · ${esc(formatoData(store.progressi[p.id]?.completata_il))}`)).join('') + '</ul>';
  }
  el.innerHTML = html;
}

// ======================= Scheda di un punto =======================
function apriScheda(id: string) {
  if (salvaNotaInSospeso) salvaNotaInSospeso();
  schedaAperta = id;
  renderScheda(id);
  apriFoglio($('#scheda'), false);
  document.body.classList.add('scheda-aperta');
  mappa.seleziona(id);
}

function chiudiScheda() {
  if (salvaNotaInSospeso) salvaNotaInSospeso();
  schedaAperta = null;
  chiudiFoglio($('#scheda'));
  document.body.classList.remove('scheda-aperta');
  mappa.seleziona(null);
}

function renderScheda(id: string) {
  if (salvaNotaInSospeso) salvaNotaInSospeso();
  const p = store.puntoPerId.get(id);
  if (!p) return;
  const c = store.catPerId.get(p.categoria)!;
  const g = store.gruppoPerId.get(c.gruppo);
  const pr = store.progressi[id];
  const fatta = !!pr?.completata;
  const origine = store.origine(id);
  const el = $('#scheda');
  const blocco = (titolo: string, testo?: string) =>
    testo?.trim() ? `<div class="blocco"><h4>${titolo}</h4><p>${esc(testo).replace(/\n/g, '<br>')}</p></div>` : '';
  const fonti = (p.fonti ?? []).map((u) => {
    const s = urlSicuro(u);
    if (!s) return '';
    const pf = piattaforma(s);
    return `<a class="fonte" href="${esc(s)}" target="_blank" rel="noopener noreferrer"><span>${pf.icona}</span>${esc(pf.nome)}<small>${esc(s.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48))}</small></a>`;
  }).join('');
  const img = srcImmagine(p.screenshot ?? '');

  el.innerHTML = `<div class="maniglia"></div>
  <div class="foglio-testa">
    <div class="titolo-scheda">
      <span class="pallino grande" style="--c:${esc(c.colore)}">${esc(c.icona)}</span>
      <div><h2>${esc(p.nome)}</h2><small style="color:${esc(c.colore)}">${esc(c.nome)}${g ? ` · ${esc(g.nome)}` : ''}</small></div>
    </div>
    <button class="btn-chiudi" data-chiudi aria-label="Chiudi">✕</button>
  </div>
  <div class="foglio-corpo">
    <label class="completata ${fatta ? 'si' : ''}">
      <span><b>${fatta ? '✅ Completata' : 'Completata'}</b>${fatta && pr?.completata_il ? `<small>il ${esc(formatoData(pr.completata_il, true))}</small>` : '<small>Attiva quando l’hai fatta</small>'}</span>
      <input type="checkbox" class="switch" id="s-completata" ${fatta ? 'checked' : ''}>
    </label>
    ${origine !== 'ufficiale' ? `<p class="etichetta-locale">${origine === 'nuovo' ? '🆕 Punto creato da te (salvato su questo dispositivo)' : '✏️ Punto modificato da te (salvato su questo dispositivo)'}</p>` : ''}
    ${blocco('Descrizione', p.descrizione)}
    ${blocco('Requisiti', p.requisiti)}
    ${blocco('Ricompensa', p.ricompensa)}
    ${fonti ? `<div class="blocco"><h4>Fonti</h4><div class="fonti">${fonti}</div></div>` : ''}
    ${img ? `<div class="blocco"><h4>Screenshot</h4><a href="${esc(img)}" target="_blank" rel="noopener"><img class="screenshot" src="${esc(img)}" alt="Screenshot di ${esc(p.nome)}" loading="lazy"></a></div>` : ''}
    <div class="blocco"><h4>Note personali</h4>
      <textarea id="s-note" rows="3" placeholder="Scrivi qui le tue note…">${esc(pr?.note ?? '')}</textarea>
      <small class="nota" id="s-note-stato"></small></div>
    ${p.tag?.length ? `<div class="tag">${p.tag.map((t) => `<span>#${esc(t)}</span>`).join('')}</div>` : ''}
    <p class="nota">${p.aggiunto_il ? `Aggiunto il ${esc(formatoData(p.aggiunto_il))}` : ''}</p>
    ${store.modifica ? `<div class="riga-bottoni">
      <button class="btn" id="s-modifica">✏️ Modifica</button>
      <button class="btn pericolo" id="s-elimina">🗑️ Elimina</button>
      ${origine === 'modificato' ? '<button class="btn" id="s-ripristina">↩️ Ripristina originale</button>' : ''}
    </div><p class="nota">Per spostarlo, trascina il pin sulla mappa. id: <code>${esc(p.id)}</code></p>` : ''}
    <button class="btn largo" id="s-vai">📍 Mostra sulla mappa</button>
  </div>`;

  collegaManiglia(el);
  el.querySelector<HTMLElement>('[data-chiudi]')!.onclick = () => chiudiScheda();
  el.querySelector<HTMLInputElement>('#s-completata')!.onchange = async (e) => {
    const v = (e.target as HTMLInputElement).checked;
    await store.setCompletata(id, v);
    toast(v ? (store.filtro.mostraCompletate ? '✅ Completata' : '✅ Completata: spostata in “Completate”') : '↩️ Completamento annullato');
  };
  const note = el.querySelector<HTMLTextAreaElement>('#s-note')!;
  const stato = el.querySelector<HTMLElement>('#s-note-stato')!;
  let timer = 0;
  note.addEventListener('input', () => {
    stato.textContent = '…';
    clearTimeout(timer);
    salvaNotaInSospeso = () => {
      clearTimeout(timer);
      salvaNotaInSospeso = null;
      void store.setNota(id, note.value).then(() => (stato.textContent = 'Salvato ✓'));
    };
    timer = window.setTimeout(() => salvaNotaInSospeso?.(), 500);
  });
  note.addEventListener('blur', () => salvaNotaInSospeso?.());
  el.querySelector<HTMLElement>('#s-vai')!.onclick = () => {
    if (vista !== 'mappa') mostraVista('mappa');
    mappa.vaiA(p);
    if (matchMedia('(max-width: 899px)').matches) el.classList.add('ridotto');
  };
  el.querySelector<HTMLElement>('#s-modifica')?.addEventListener('click', () => apriModulo(p));
  el.querySelector<HTMLElement>('#s-elimina')?.addEventListener('click', async () => {
    if (!confirm(`Eliminare “${p.nome}”?\n\nI tuoi progressi su questo punto restano salvati.`)) return;
    await store.eliminaPunto(p.id);
    chiudiScheda();
    toast('🗑️ Punto eliminato');
  });
  el.querySelector<HTMLElement>('#s-ripristina')?.addEventListener('click', async () => {
    await store.ripristinaPunto(p.id);
    toast('↩️ Ripristinato');
  });
}

// ======================= Modulo nuovo/modifica punto =======================
function apriModulo(p: Punto | null, pos?: { x: number; y: number }) {
  const el = $('#modulo');
  const nuovo = !p;
  const base: Punto = p ?? {
    id: '', nome: '', categoria: ultimaCategoria(), x: arrotonda(pos!.x), y: arrotonda(pos!.y),
    descrizione: '', requisiti: '', ricompensa: '', fonti: [], tag: [], screenshot: '', aggiunto_il: oggiISO(),
  };
  let screenshot = base.screenshot ?? '';
  const opzioni = store.categorie.gruppi.map((g) => `<optgroup label="${esc(g.nome)}">${store.categorie.categorie
    .filter((c) => c.gruppo === g.id)
    .map((c) => `<option value="${esc(c.id)}" ${c.id === base.categoria ? 'selected' : ''}>${esc(c.icona)} ${esc(c.nome)}</option>`)
    .join('')}</optgroup>`).join('');

  el.innerHTML = `<div class="maniglia"></div>
  <div class="foglio-testa"><h2>${nuovo ? 'Nuovo punto' : 'Modifica punto'}</h2><button class="btn-chiudi" data-chiudi aria-label="Chiudi">✕</button></div>
  <form class="foglio-corpo modulo" novalidate>
    <label>Nome *<input name="nome" required value="${esc(base.nome)}" placeholder="Es. Rapina alla gioielleria"></label>
    <label>Categoria *<select name="categoria">${opzioni}</select></label>
    <label>Descrizione<textarea name="descrizione" rows="3">${esc(base.descrizione)}</textarea></label>
    <label>Requisiti<textarea name="requisiti" rows="2">${esc(base.requisiti)}</textarea></label>
    <label>Ricompensa<input name="ricompensa" value="${esc(base.ricompensa)}"></label>
    <label>Link fonti <small>(uno per riga: TikTok, Instagram, YouTube…)</small>
      <textarea name="fonti" rows="3" inputmode="url" placeholder="https://www.tiktok.com/…">${esc((base.fonti ?? []).join('\n'))}</textarea></label>
    <label>Tag <small>(separati da virgola)</small><input name="tag" value="${esc((base.tag ?? []).join(', '))}"></label>
    <div class="campo-foto"><span>Screenshot</span>
      <div id="m-anteprima"></div>
      <div class="riga-bottoni">
        <button type="button" class="btn" id="m-foto">📷 Scegli foto</button>
        <button type="button" class="btn" id="m-togli-foto">Togli</button>
      </div>
      <input name="screenshot-url" placeholder="…oppure un link/percorso (es. screenshot/foto.jpg)" value="${screenshot.startsWith('data:') ? '' : esc(screenshot)}">
    </div>
    <p class="nota">Posizione: x ${base.x.toFixed(4)}, y ${base.y.toFixed(4)}${nuovo ? '' : ' · per spostarlo trascina il pin sulla mappa (in modalità modifica)'}</p>
    <p class="errore" id="m-errore" hidden></p>
    <div class="riga-bottoni fissa">
      <button type="button" class="btn" data-chiudi>Annulla</button>
      <button type="submit" class="btn primario">💾 Salva</button>
    </div>
  </form>`;

  const form = el.querySelector('form')!;
  const anteprima = el.querySelector<HTMLElement>('#m-anteprima')!;
  const urlInput = form.elements.namedItem('screenshot-url') as HTMLInputElement;
  const mostraAnteprima = () => {
    const s = srcImmagine(screenshot);
    anteprima.innerHTML = s ? `<img src="${esc(s)}" alt="anteprima">` : '';
  };
  mostraAnteprima();
  urlInput.addEventListener('input', () => { screenshot = urlInput.value.trim(); mostraAnteprima(); });
  el.querySelector<HTMLElement>('#m-foto')!.onclick = async () => {
    const f = await scegliFile('image/*');
    if (!f) return;
    try {
      screenshot = await fotoComeDataUrl(f);
      urlInput.value = '';
      mostraAnteprima();
    } catch {
      toast('Impossibile leggere la foto');
    }
  };
  el.querySelector<HTMLElement>('#m-togli-foto')!.onclick = () => { screenshot = ''; urlInput.value = ''; mostraAnteprima(); };
  el.querySelectorAll<HTMLElement>('[data-chiudi]').forEach((b) => (b.onclick = () => chiudiFoglio(el)));
  collegaManiglia(el);

  form.onsubmit = async (e) => {
    e.preventDefault();
    const v = (n: string) => ((form.elements.namedItem(n) as HTMLInputElement).value ?? '').trim();
    const errore = el.querySelector<HTMLElement>('#m-errore')!;
    const nome = v('nome');
    if (!nome) { errore.hidden = false; errore.textContent = 'Il nome è obbligatorio.'; return; }
    const righe = v('fonti').split(/\s*\n\s*|\s+(?=https?:\/\/)/).map((s) => s.trim()).filter(Boolean);
    const sbagliati = righe.filter((u) => !urlSicuro(u));
    if (sbagliati.length) {
      errore.hidden = false;
      errore.textContent = `Questi link non sono validi (devono iniziare con https://): ${sbagliati.join(', ')}`;
      return;
    }
    const punto: Punto = {
      ...base,
      id: base.id || store.nuovoId(nome),
      nome,
      categoria: v('categoria'),
      descrizione: v('descrizione'),
      requisiti: v('requisiti'),
      ricompensa: v('ricompensa'),
      fonti: righe.map((u) => urlSicuro(u)!),
      tag: v('tag').split(',').map((t) => t.trim()).filter(Boolean),
      screenshot,
    };
    try { localStorage.setItem('gta6-ultima-categoria', punto.categoria); } catch { /* */ }
    try {
      await store.salvaPunto(punto);
    } catch (err) {
      errore.hidden = false;
      errore.textContent = 'Salvataggio non riuscito: ' + (err as Error).message;
      return;
    }
    chiudiFoglio(el);
    // se la categoria è nascosta dai filtri, la rendiamo visibile così il punto si vede
    if (!store.filtro.categorie.has(punto.categoria)) {
      const s = new Set(store.filtro.categorie); s.add(punto.categoria); store.setFiltro({ categorie: s });
    }
    toast(nuovo ? '📍 Punto aggiunto' : '💾 Modifiche salvate');
    apriScheda(punto.id);
  };

  apriFoglio(el, true);
  if (nuovo) setTimeout(() => (form.elements.namedItem('nome') as HTMLInputElement).focus(), 250);
}

const arrotonda = (n: number) => Math.round(Math.min(1, Math.max(0, n)) * 1e5) / 1e5;

function ultimaCategoria() {
  try {
    const c = localStorage.getItem('gta6-ultima-categoria');
    if (c && store.catPerId.has(c)) return c;
  } catch { /* */ }
  return store.categorie.categorie[0]?.id ?? '';
}

// ======================= Modalità modifica =======================
function setModifica(v: boolean) {
  store.modifica = v;
  document.body.classList.toggle('in-modifica', v);
  $('#banner-modifica').hidden = !v;
  $('#btn-aggiungi').hidden = !v;
  $('#mirino').hidden = !v;
  store.emetti('modifica');
  if (v && vista !== 'mappa') mostraVista('mappa');
}

// ======================= Altro (impostazioni, backup) =======================
function renderAltro() {
  const el = $('#vista-altro');
  const problemi = [...store.problemi, ...store.problemiLocali];
  const nLoc = store.numeroModificheLocali();
  const tot = store.punti.length;
  const fatte = store.punti.filter((p) => store.completata(p.id)).length;
  el.innerHTML = `
  <div class="intestazione-vista"><h2>Altro</h2><p class="sotto-titolo">${fatte} completate su ${tot} punti</p></div>

  <div class="card">
    <label class="riga-switch"><span><b>✏️ Modalità modifica</b><small>Tieni premuto sulla mappa per aggiungere un punto, trascina i pin per spostarli, modifica o elimina dalla scheda.</small></span>
    <input type="checkbox" class="switch" id="a-modifica" ${store.modifica ? 'checked' : ''}></label>
  </div>

  <div class="card"><h3>💾 Backup dei progressi</h3>
    <p class="nota">Salva completate, note e i punti creati da te in un file. Usalo per fare un backup o per passare i dati tra iPhone e Mac (esporta da uno, importa nell’altro: i dati vengono uniti, non cancellati).</p>
    <div class="riga-bottoni"><button class="btn" id="a-esporta">⬆️ Esporta backup</button><button class="btn" id="a-importa">⬇️ Importa backup</button></div>
  </div>

  <div class="card"><h3>📍 Punti creati o modificati da te</h3>
    <p class="nota">${nLoc ? `Hai <b>${nLoc}</b> modifiche salvate solo su questo dispositivo (${store.locali.nuovi.length} nuovi, ${Object.keys(store.locali.modificati).length} modificati, ${store.locali.eliminati.length} eliminati).` : 'Nessuna modifica locale.'}
    Esporta il file e mandalo a Claude per integrarlo nei dati ufficiali (<code>data/points.json</code>).</p>
    <div class="riga-bottoni">
      <button class="btn" id="a-esporta-tutti">Esporta tutti i punti (points.json)</button>
      <button class="btn" id="a-esporta-miei" ${nLoc ? '' : 'disabled'}>Esporta solo i miei</button>
    </div>
  </div>

  <div class="card"><h3>📶 Mappa offline</h3>
    <p class="nota">Le parti della mappa che guardi restano salvate per l’uso offline. Per avere subito tutta la mappa offline (consigliato prima di usarla senza rete), scaricala qui.</p>
    <button class="btn" id="a-offline" ${mappa.senzaImmagine ? 'disabled' : ''}>⬇️ Scarica tutta la mappa</button>
    <p class="nota" id="a-offline-stato"></p>
  </div>

  <div class="card"><h3>${problemi.length ? `⚠️ Problemi nei dati (${problemi.length})` : '✅ Dati corretti'}</h3>
    ${problemi.length ? `<ul class="problemi">${problemi.map((p) => `<li>${esc(p.messaggio)}</li>`).join('')}</ul>` : '<p class="nota">Nessun problema trovato in categorie e punti.</p>'}
  </div>

  <div class="card"><h3>ℹ️ Info</h3>
    <p class="nota">Mappa: ${mappa.senzaImmagine ? 'nessuna immagine caricata' : `${esc(mappa.info.immagine)} (${mappa.info.larghezza}×${mappa.info.altezza}, ${mappa.info.modalita === 'tile' ? 'a tile' : 'immagine singola'})`}<br>
    Categorie: ${store.categorie.categorie.length} · Punti: ${tot}<br>
    Su iPhone: Safari → Condividi → “Aggiungi alla schermata Home”. Attenzione: l’app sulla Home ha dati separati da Safari.</p>
    <p class="nota">Crediti: posizioni dei luoghi da <a href="https://map.gtadb.org" target="_blank" rel="noopener">GTA VI Landmarks Data – gtadb.org</a> (licenza <a href="https://creativecommons.org/licenses/by/4.0/deed.it" target="_blank" rel="noopener">CC BY 4.0</a>), convertite nelle coordinate di questa mappa. Elenco missioni da <a href="https://www.gtabase.com/gta-6/missions/" target="_blank" rel="noopener">gtabase.com</a>.</p>
    <p class="nota" id="a-versione"></p>
  </div>`;

  el.querySelector<HTMLInputElement>('#a-modifica')!.onchange = (e) => setModifica((e.target as HTMLInputElement).checked);
  el.querySelector<HTMLElement>('#a-esporta')!.onclick = () =>
    salvaFile(`gta6-backup-${dataFile()}.json`, JSON.stringify(store.backup(), null, 2));
  el.querySelector<HTMLElement>('#a-importa')!.onclick = async () => {
    const f = await scegliFile('application/json,.json');
    if (!f) return;
    try {
      const msg = await store.importaBackup(JSON.parse(await f.text()));
      toast('✅ ' + msg, 4000);
    } catch (e) {
      alert('Importazione non riuscita: ' + (e as Error).message);
    }
  };
  el.querySelector<HTMLElement>('#a-esporta-tutti')!.onclick = () =>
    salvaFile('points.json', JSON.stringify(store.esportaPunti(false), null, 2) + '\n');
  el.querySelector<HTMLElement>('#a-esporta-miei')!.onclick = () =>
    salvaFile(`punti-miei-${dataFile()}.json`, JSON.stringify(store.esportaPunti(true), null, 2) + '\n');
  el.querySelector<HTMLElement>('#a-offline')!.onclick = (e) => scaricaMappa(e.target as HTMLButtonElement);
  el.querySelector<HTMLElement>('#a-versione')!.textContent = `Versione app: ${__VERSIONE__}`;
}

async function scaricaMappa(btn: HTMLButtonElement) {
  const stato = $('#a-offline-stato');
  if (!navigator.serviceWorker?.controller) {
    stato.textContent = 'Funziona solo sull’app pubblicata (dopo il primo caricamento). Ricarica la pagina e riprova.';
    return;
  }
  const urls = mappa.urlTile();
  btn.disabled = true;
  let fatti = 0;
  let errori = 0;
  const coda = [...urls];
  const lavoratore = async () => {
    while (coda.length) {
      const u = coda.shift()!;
      try { const r = await fetch(u); if (!r.ok) errori++; } catch { errori++; }
      fatti++;
      if (fatti % 10 === 0 || fatti === urls.length) stato.textContent = `Scaricamento… ${fatti}/${urls.length}`;
    }
  };
  await Promise.all(Array.from({ length: 6 }, lavoratore));
  stato.textContent = errori ? `Completato con ${errori} errori: riprova con una connessione stabile.` : `✅ Mappa salvata per l’uso offline (${urls.length} parti).`;
  btn.disabled = false;
}

// ======================= Fogli (bottom sheet) =======================
function apriFoglio(el: HTMLElement, conVelo: boolean) {
  el.hidden = false;
  el.classList.remove('ridotto');
  requestAnimationFrame(() => el.classList.add('aperto'));
  if (conVelo) $('#velo').hidden = false;
  el.querySelector<HTMLElement>('.foglio-corpo')?.scrollTo(0, 0);
}

function chiudiFoglio(el: HTMLElement) {
  el.classList.remove('aperto');
  const altriConVelo = ['#modulo', '#pannello-filtri'].map((s) => $(s)).filter((x) => x !== el && !x.hidden);
  if (!altriConVelo.length) $('#velo').hidden = true;
  setTimeout(() => { if (!el.classList.contains('aperto')) el.hidden = true; }, 250);
}

/** Trascinando la maniglia verso il basso il foglio si chiude */
function collegaManiglia(el: HTMLElement) {
  const testa = [el.querySelector<HTMLElement>('.maniglia'), el.querySelector<HTMLElement>('.foglio-testa')].filter(Boolean) as HTMLElement[];
  for (const h of testa) {
    let y0 = 0;
    let dy = 0;
    let attivo = false;
    h.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button')) return;
      if (matchMedia('(min-width: 900px)').matches) return;
      attivo = true; y0 = e.clientY; dy = 0;
      h.setPointerCapture(e.pointerId);
      el.style.transition = 'none';
    });
    h.addEventListener('pointermove', (e) => {
      if (!attivo) return;
      dy = Math.max(0, e.clientY - y0);
      el.style.transform = `translateY(${dy}px)`;
    });
    const fine = () => {
      if (!attivo) return;
      attivo = false;
      el.style.transition = '';
      el.style.transform = '';
      if (dy > 90) {
        if (el.id === 'scheda') chiudiScheda(); else chiudiFoglio(el);
      } else if (dy < 5 && el.classList.contains('ridotto')) {
        el.classList.remove('ridotto');
      }
    };
    h.addEventListener('pointerup', fine);
    h.addEventListener('pointercancel', fine);
  }
}

// ======================= Service worker (offline + aggiornamenti) =======================
function avviaServiceWorker() {
  if (!('serviceWorker' in navigator) || import.meta.env.DEV) return;
  const aggiorna = registerSW({
    onNeedRefresh() {
      const b = document.createElement('div');
      b.className = 'banner-aggiornamento';
      b.innerHTML = '🔄 Nuova versione disponibile <button class="btn piccolo primario">Aggiorna</button>';
      b.querySelector('button')!.onclick = () => aggiorna(true);
      document.body.appendChild(b);
    },
    onOfflineReady() {
      toast('📶 App pronta per l’uso offline');
    },
  });
}

declare const __VERSIONE__: string;

avvia().catch((e) => {
  console.error(e);
  document.body.innerHTML = `<div class="errore-avvio"><h1>Errore all’avvio</h1><p>${esc((e as Error).message)}</p><p>Prova a ricaricare la pagina.</p></div>`;
});
