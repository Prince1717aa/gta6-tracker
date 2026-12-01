# GTA VI Tracker

Una web app personale per segnare su una mappa missioni, attività e negozi di GTA VI e tenere traccia di cosa hai completato.
Funziona su iPhone (installata sulla schermata Home, anche offline) e su Mac.

> I punti di partenza sono **3 punti d'esempio** marcati "ESEMPIO". Puoi cancellarli quando vuoi (vedi [Aggiungere o modificare punti](#aggiungere-o-modificare-punti)).
> L'app **non contiene la mappa del gioco**: usa un'immagine che carichi tu.

---

## Indice

1. [Come è fatto il progetto](#come-è-fatto-il-progetto)
2. [Pubblicare l'app la prima volta](#pubblicare-lapp-la-prima-volta)
3. [Aprirla su iPhone e aggiungerla alla Home](#aprirla-su-iphone-e-aggiungerla-alla-home)
4. [Caricare o cambiare l'immagine della mappa](#caricare-o-cambiare-limmagine-della-mappa)
5. [Usare l'app](#usare-lapp)
6. [Aggiungere o modificare punti](#aggiungere-o-modificare-punti)
7. [Aggiungere o rinominare categorie](#aggiungere-o-rinominare-categorie)
8. [Ripubblicare dopo una modifica](#ripubblicare-dopo-una-modifica)
9. [Backup e passaggio dati iPhone ↔ Mac](#backup-e-passaggio-dati-iphone--mac)
10. [Usarla sul tuo Mac (facoltativo)](#usarla-sul-tuo-mac-facoltativo)
11. [Problemi comuni](#problemi-comuni)

---

## Come è fatto il progetto

```
data/
  categories.json   ← le categorie (nome, gruppo, icona, colore)
  points.json       ← i punti sulla mappa
public/
  map/              ← QUI va l'immagine della mappa (una sola)
  screenshot/       ← qui puoi mettere gli screenshot dei punti
  icone/            ← icone dell'app
src/                ← il codice dell'app (non serve toccarlo)
scripts/            ← script per mappa, controllo dati e pubblicazione
```

**I tuoi progressi** (missioni completate, note personali, punti creati dall'app) **non sono nei file del progetto**: restano salvati nel browser del dispositivo, collegati all'`id` di ogni punto. Per questo puoi aggiornare o aggiungere punti senza perdere niente.

---

## Pubblicare l'app la prima volta

L'app viene pubblicata gratis con **GitHub Pages**. Ti serve solo un account GitHub.

1. **Crea un account** su <https://github.com> (se non ce l'hai).
2. **Crea un repository vuoto**: in alto a destra **+** → **New repository**.
   - *Repository name*: `gta6-tracker` (o il nome che vuoi)
   - Scegli **Public** (con l'account gratuito GitHub Pages funziona solo con repository pubblici).
   - **Non** spuntare "Add a README". Premi **Create repository**.
3. **Carica il progetto** nel repository. Il modo più semplice:
   - scrivi a Claude il nome del repository (es. `tuonome/gta6-tracker`) e chiedigli di caricarlo: lo farà per te;
   - **oppure**, da solo: nella pagina del repository vuoto clicca **uploading an existing file**, trascina **il contenuto** della cartella del progetto (tutte le cartelle e i file, **esclusa** la cartella `node_modules` se c'è) e premi **Commit changes**.
     ⚠️ La cartella `.github` è nascosta sul Mac: nel Finder premi `Cmd + Shift + .` per vederla e trascinarla insieme al resto. Senza di lei la pubblicazione automatica non parte.
4. **Attiva GitHub Pages**: nel repository vai su **Settings** → **Pages** (menu a sinistra) → in **Build and deployment**, alla voce **Source** scegli **GitHub Actions**.
5. **Aspetta 2–3 minuti.** Nella scheda **Actions** del repository vedrai "Pubblica su GitHub Pages" con un pallino giallo che diventa una spunta verde ✅.
6. L'indirizzo della tua app sarà:
   `https://TUO-NOME-UTENTE.github.io/gta6-tracker/`
   (lo trovi anche in **Settings → Pages**, in alto).

---

## Aprirla su iPhone e aggiungerla alla Home

1. Apri **Safari** sull'iPhone (deve essere Safari) e vai all'indirizzo dell'app.
2. Tocca il pulsante **Condividi** (il quadrato con la freccia verso l'alto).
3. Scorri e tocca **Aggiungi alla schermata Home** → **Aggiungi**.
4. Da ora apri l'app dall'icona sulla Home: si apre a schermo intero, come un'app vera.
5. **Prima di usarla offline**: aprila una volta con internet, vai in **Altro → Mappa offline → Scarica tutta la mappa**.

> ⚠️ L'app sulla Home e Safari hanno **memorie separate**: i progressi segnati in una non compaiono nell'altra. Usa sempre l'icona sulla Home.

**Aggiornamenti:** quando pubblichi una nuova versione, aprendo l'app compare *"Nuova versione disponibile"*: tocca **Aggiorna**. I progressi non si perdono.

---

## Caricare o cambiare l'immagine della mappa

1. Prepara l'immagine della mappa (JPG, PNG o WEBP). Più è grande, più si vede nitida quando zoomi.
2. Mettila nella cartella **`public/map/`** del progetto. Il nome non conta (es. `mappa.jpg`), ma **ci deve essere una sola immagine** in quella cartella: se la sostituisci, cancella la vecchia.
   - Dal sito GitHub: apri la cartella `public/map` → **Add file** → **Upload files** → trascina l'immagine → **Commit changes**.
     Per cancellare la vecchia: aprila e premi i tre puntini **…** → **Delete file** → **Commit changes**.
3. Fatto: GitHub crea in automatico le **tile** (tanti quadratini 256×256 che rendono lo zoom fluido anche su iPhone) e ripubblica l'app.

**Limiti di dimensione:** dal sito GitHub puoi caricare file fino a **25 MB**; con `npm run deploy` (o chiedendo a Claude) fino a **100 MB**. Se la tua immagine è più grande, sul Mac aprila con **Anteprima** → **File → Esporta…** → formato **JPEG**, qualità circa 85%: la risoluzione resta identica, il file diventa molto più leggero.

**I punti restano al loro posto** anche se cambi l'immagine: le posizioni sono salvate come frazioni della larghezza e dell'altezza (da 0 a 1), non in pixel. Basta che la nuova immagine abbia **la stessa inquadratura** (stessi bordi) della vecchia, anche se ha una risoluzione diversa.

Se non c'è nessuna immagine, l'app mostra una griglia vuota con un avviso.

---

## Usare l'app

- **Mappa**: zoom e spostamento con le dita (o rotella/trackpad sul Mac). I pin vicini si raggruppano in un cerchio con un numero: toccalo per avvicinarti. Il pulsante **⌖** ricentra la mappa.
- **Barra delle categorie** (sotto la ricerca): tocca una categoria per vedere **solo** quella; toccala di nuovo per tornare a tutte. Il numero accanto (es. `3/12`) indica **completate / totali**.
- **Filtri** (in alto a destra): selezione di più categorie insieme, pulsanti **Tutte** e **Nessuna**, interruttore **Mostra completate** e l'opzione *Selezione multipla* (così anche nella barra un tocco aggiunge/toglie una categoria).
- **Cerca**: filtra per nome (anche nei tag).
- **Lista**: gli stessi punti della mappa, con gli stessi filtri. Tocca un elemento per vederlo sulla mappa; il cerchio a destra lo segna come completato.
- **Scheda di un punto**: tocca un pin. Trovi descrizione, requisiti, ricompensa, link alle fonti (TikTok, Instagram, YouTube…), screenshot, **note personali** (si salvano da sole) e l'interruttore **Completata**.
- **Completate**: l'elenco di ciò che hai fatto, con la data. Tocca il cerchio verde per annullare.
- **Altro**: modalità modifica, backup, esportazione punti, mappa offline, eventuali problemi nei dati.

---

## Aggiungere o modificare punti

### Dall'app (comodo, anche da iPhone)

1. **Altro** → attiva **Modalità modifica**.
2. Sulla mappa **tieni premuto** nel punto giusto (oppure centra la mappa sul mirino rosa e premi **＋**).
3. Compila il modulo (nome, categoria, descrizione, link, foto…) e premi **Salva**.
4. In modalità modifica puoi anche **trascinare** i pin per spostarli, e dalla scheda di un punto **Modifica** o **Elimina**.

I punti creati o modificati così sono salvati **solo su quel dispositivo**. Per renderli "ufficiali" (visibili ovunque e al sicuro):

5. **Altro** → **Esporta solo i miei** (oppure **Esporta tutti i punti**) → invia il file a Claude e chiedigli di integrarlo in `data/points.json`.
6. Dopo la pubblicazione, l'app riconosce da sola i punti integrati e toglie le copie locali (niente doppioni).

### Chiedendo a Claude

Dai a Claude descrizione, posizione approssimativa (es. "in alto a destra, vicino al porto" o le coordinate che vedi nel modulo dell'app) e i link TikTok/Instagram: aggiungerà i punti a `data/points.json` e ripubblicherà.

### A mano, modificando `data/points.json`

Ogni punto è un blocco così (le virgole tra un blocco e l'altro sono importanti):

```json
{
  "id": "rapina-gioielleria-centro",
  "nome": "Rapina alla gioielleria",
  "categoria": "rapine",
  "x": 0.4213,
  "y": 0.5510,
  "descrizione": "Testo libero",
  "requisiti": "",
  "ricompensa": "",
  "fonti": ["https://www.tiktok.com/@utente/video/123"],
  "tag": ["centro"],
  "screenshot": "screenshot/gioielleria.jpg",
  "aggiunto_il": "2026-12-01"
}
```

| Campo | Cosa contiene |
|---|---|
| `id` | Codice **unico e permanente** (minuscole, numeri, trattini). **Non cambiarlo mai**: i tuoi progressi sono legati a questo. |
| `nome` | Il nome che vedi nell'app. |
| `categoria` | L'`id` di una categoria di `data/categories.json` (es. `rapine`, `bar`, `atm`). |
| `x`, `y` | Posizione, da 0 a 1. `x`: 0 = bordo sinistro, 1 = bordo destro. `y`: 0 = bordo in alto, 1 = bordo in basso. Le vedi nel modulo dell'app quando crei un punto. |
| `descrizione`, `requisiti`, `ricompensa` | Testo libero (può essere vuoto `""`). |
| `fonti` | Elenco di link tra `[ ]`, separati da virgole. |
| `tag` | Parole chiave (usate anche dalla ricerca). |
| `screenshot` | Facoltativo: percorso di un'immagine in `public/screenshot/` (es. `"screenshot/foto.jpg"`) oppure un link. |
| `aggiunto_il` | Data nel formato `AAAA-MM-GG`. |

**Per cancellare i punti d'esempio** togli da `points.json` i tre blocchi con `"id": "esempio-..."`. Il file deve restare un elenco valido: se li togli tutti, scrivi semplicemente `[]`.

L'app controlla i dati all'avvio: un punto con categoria inesistente o coordinate fuori dalla mappa viene nascosto e segnalato in **Altro → Problemi nei dati**, senza bloccare l'app. Anche `npm run controlla` (e ogni pubblicazione) esegue lo stesso controllo.

---

## Aggiungere o rinominare categorie

Apri `data/categories.json`. Ci sono due elenchi:

- `gruppi`: i due gruppi (*Attività* e *Negozi e servizi*). `forma` decide la forma dei pin: `"cerchio"` o `"quadrato"`.
- `categorie`: ogni categoria ha

```json
{ "id": "gare", "nome": "Gare", "gruppo": "attivita", "icona": "🏁", "colore": "#3b82f6" }
```

- **Rinominare**: cambia solo `nome` (e se vuoi `icona` o `colore`). **Non cambiare l'`id`**, altrimenti i punti di quella categoria verrebbero segnalati come "categoria inesistente".
- **Aggiungere**: copia una riga, scegli un `id` nuovo (minuscole e trattini), un `nome`, il `gruppo` (`attivita` o `negozi`), un'emoji come `icona` e un `colore` (codice esadecimale, es. `#ff0000`; puoi sceglierlo su <https://htmlcolorcodes.com>).
- L'ordine nel file è l'ordine nell'app.

---

## Ripubblicare dopo una modifica

Ci sono tre modi, scegli quello più comodo:

1. **Chiedi a Claude**: gli dici cosa cambiare, lui modifica e ripubblica.
2. **Dal sito GitHub**: apri il file (es. `data/points.json`), premi la matita ✏️, modifica, poi **Commit changes**. La pubblicazione parte da sola (2–3 minuti, scheda **Actions**).
3. **Dal Mac con un solo comando** (serve aver fatto la [preparazione](#usarla-sul-tuo-mac-facoltativo)): nel Terminale, dentro la cartella del progetto,

   ```bash
   npm run deploy
   ```

   Il comando controlla i dati, verifica che l'app si costruisca senza errori e invia tutto a GitHub, che la pubblica.

Se la spunta in **Actions** diventa una ❌ rossa, aprila: il messaggio dice cosa non va (di solito una virgola mancante in un file JSON). La versione precedente resta online finché non correggi.

---

## Backup e passaggio dati iPhone ↔ Mac

In **Altro → Backup dei progressi**:

- **Esporta backup**: crea un file con completate, note e punti creati da te. Su iPhone si apre il menu Condividi: scegli **Salva su File** (o inviatelo via AirDrop/email). Sul Mac il file finisce in Download.
- **Importa backup**: scegli il file. I dati vengono **uniti** a quelli già presenti (per ogni punto vince la modifica più recente): non si cancella nulla.

Per passare i dati dall'iPhone al Mac: esporta sull'iPhone → AirDrop al Mac → sul Mac **Importa backup**. E viceversa.
Ogni tanto fai un backup: se cancelli l'app dalla Home, i suoi dati vengono cancellati con lei.

---

## Usarla sul tuo Mac (facoltativo)

Serve solo se vuoi provare l'app in locale o usare `npm run deploy`. Altrimenti puoi fare tutto dal sito GitHub o chiedendo a Claude.

1. Installa **Node.js** (versione 22 o più recente, "LTS") da <https://nodejs.org> e **GitHub Desktop** da <https://desktop.github.com>.
2. In GitHub Desktop: **File → Clone repository** → scegli `gta6-tracker` → **Clone**. Prendi nota della cartella in cui lo salva.
3. Apri il **Terminale** (Cmd + Spazio, scrivi "Terminale"), scrivi `cd ` (con lo spazio), trascina dentro la cartella del progetto e premi Invio.
4. La prima volta installa le dipendenze:

   ```bash
   npm install
   ```

5. Per provare l'app sul Mac:

   ```bash
   npm run dev
   ```

   Apri l'indirizzo che compare (es. `http://localhost:5173`). Per fermarla: `Ctrl + C`. Con `--host` vedrai anche un indirizzo tipo `http://192.168.x.x:5173` da aprire sull'iPhone se è sulla stessa rete Wi‑Fi.
6. Per pubblicare: `npm run deploy` (la prima volta il Mac potrebbe chiederti di accedere a GitHub).

Altri comandi utili:

| Comando | A cosa serve |
|---|---|
| `npm run controlla` | Controlla `categories.json` e `points.json` e segnala errori. |
| `npm run mappa` | Ricrea le tile della mappa (lo fa già da solo il build). |
| `npm run build` | Costruisce la versione da pubblicare nella cartella `dist/`. |
| `npm run preview` | Prova la versione costruita (anche offline). |

---

## Problemi comuni

- **Non vedo i punti**: controlla in alto che non sia attiva una sola categoria, che la ricerca sia vuota e che il filtro non sia su *Nessuna* (tocca **Tutte**).
- **Un punto è sparito dopo averlo completato**: è normale, lo trovi in **Completate** (oppure attiva *Mostra completate*).
- **Ho aggiornato ma l'iPhone mostra la versione vecchia**: chiudi e riapri l'app; quando compare *Nuova versione disponibile* tocca **Aggiorna**.
- **"Problemi nei dati" in Altro**: leggi il messaggio, di solito è una categoria scritta male o una coordinata fuori da 0–1.
- **La mappa non si vede offline**: aprila una volta con internet e usa **Altro → Scarica tutta la mappa**.

---

## Crediti

- **Posizioni dei luoghi** usate per le missioni: *GTA VI Landmarks Data (CC BY 4.0) — https://map.gtadb.org*, © GTADB.ORG and contributors, licenza [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Modifiche: le coordinate di gioco sono state convertite nelle coordinate dell'immagine della mappa (0–1).
- **Elenco e ordine delle missioni**: [gtabase.com](https://www.gtabase.com/gta-6/missions/) (ogni scheda ha il link alla pagina della missione). Le descrizioni nell'app sono riassunti scritti per questo progetto.
- Grand Theft Auto, GTA VI e i nomi collegati appartengono a Rockstar Games / Take-Two Interactive. Progetto personale non ufficiale.
