# Note per Claude (manutenzione del progetto)

App personale "GTA VI Tracker": PWA Vite + TypeScript + Leaflet (CRS.Simple). L'utente non è uno sviluppatore: rispondi in italiano, con passaggi semplici.

## Regole sui dati
- `data/points.json` è un array di punti. Campi: id, nome, categoria, x, y, descrizione, requisiti, ricompensa, fonti, tag, screenshot, aggiunto_il (stesso ordine).
- `id`: unico, stabile, minuscole e trattini (es. `rapina-gioielleria-centro`). MAI cambiare o riusare un id esistente: i progressi dell'utente (IndexedDB) sono legati all'id.
- `x`, `y` normalizzati 0–1 rispetto all'immagine (0,0 = alto a sinistra). Arrotonda a 4 decimali.
- `categoria` deve essere un id di `data/categories.json`. Non cambiare gli id delle categorie.
- NON inventare contenuti del gioco: aggiungi solo ciò che l'utente fornisce. Se la posizione è vaga, chiedi o segnalalo nella risposta.
- Quando l'utente invia un file esportato dall'app ("Esporta solo i miei" / "Esporta tutti i punti"), integra i punti in `data/points.json` mantenendo gli id così come sono: l'app rimuove da sola le copie locali identiche.

## Comandi
- `npm run controlla` – valida i dati (eseguito anche da build e deploy).
- `npm run build` – controlla dati, genera le tile da `public/map/<immagine>` (gitignored), typecheck, build.
- La pubblicazione avviene con GitHub Actions (`.github/workflows/pubblica.yml`) a ogni push su `main`.

## Struttura
- `src/store.ts` stato, progressi (separati dai punti), punti locali (nuovi/modificati/eliminati), import/export.
- `src/mappa.ts` Leaflet, conversione coordinate normalizzate ↔ mappa, clustering.
- `src/main.ts` interfaccia. `src/validazione.ts` usata sia dall'app sia dallo script Node (type stripping, Node ≥ 22.18).
- Lo zoom minimo della mappa deve restare intero (bug del clustering con zoom minimo frazionario).
