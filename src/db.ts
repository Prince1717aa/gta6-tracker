// Mini archivio chiave/valore su IndexedDB (con ripiego in memoria se IndexedDB non è disponibile).

const NOME_DB = 'gta6-tracker';
const STORE = 'kv';
let dbPromessa: Promise<IDBDatabase> | null = null;
const memoria = new Map<string, unknown>();

function apri(): Promise<IDBDatabase> {
  if (!dbPromessa) {
    dbPromessa = new Promise((resolve, reject) => {
      const req = indexedDB.open(NOME_DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromessa;
}

export async function leggi<T>(chiave: string): Promise<T | undefined> {
  try {
    const db = await apri();
    return await new Promise<T | undefined>((resolve, reject) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(chiave);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    console.warn('IndexedDB non disponibile, uso la memoria', e);
    return memoria.get(chiave) as T | undefined;
  }
}

export async function scrivi(chiave: string, valore: unknown): Promise<void> {
  memoria.set(chiave, valore);
  const db = await apri();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(valore, chiave);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

/** Chiede al browser di non cancellare i dati in automatico. */
export async function chiediPersistenza() {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch { /* non importante */ }
}
