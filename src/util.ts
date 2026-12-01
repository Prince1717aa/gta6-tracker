// Funzioni di utilità.

/** Rende sicuro un testo da inserire nell'HTML */
export function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/** minuscolo e senza accenti, per la ricerca */
export function normalizzaTesto(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function oggiISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatoData(iso?: string, conOra = false) {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso);
  if (isNaN(+d)) return iso;
  return d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric', ...(conOra ? { hour: '2-digit', minute: '2-digit' } : {}) });
}

/** Link sicuri: solo http/https */
export function urlSicuro(u: string): string | null {
  try {
    const url = new URL(u.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

/** Percorso di un'immagine: URL completo, data: (foto dal telefono) o percorso relativo nel progetto */
export function srcImmagine(s: string): string | null {
  const t = s.trim();
  if (!t) return null;
  if (t.startsWith('data:image/')) return t;
  if (/^https?:\/\//i.test(t)) return urlSicuro(t);
  if (/^[\w\-./ ]+$/.test(t) && !t.includes('..')) return import.meta.env.BASE_URL + t.replace(/^\/+/, '');
  return null;
}

export function piattaforma(u: string): { nome: string; icona: string } {
  let host = '';
  try { host = new URL(u).hostname.replace(/^www\./, ''); } catch { /* */ }
  if (host.includes('tiktok')) return { nome: 'TikTok', icona: '🎵' };
  if (host.includes('instagram')) return { nome: 'Instagram', icona: '📸' };
  if (host.includes('youtube') || host === 'youtu.be') return { nome: 'YouTube', icona: '▶️' };
  if (host === 'x.com' || host.includes('twitter')) return { nome: 'X', icona: '𝕏' };
  if (host.includes('reddit')) return { nome: 'Reddit', icona: '👽' };
  if (host.includes('twitch')) return { nome: 'Twitch', icona: '🎮' };
  if (host.includes('facebook')) return { nome: 'Facebook', icona: '📘' };
  return { nome: host || 'Link', icona: '🔗' };
}

const touch = () => matchMedia('(pointer: coarse)').matches;

/** Salva un file: su iPhone apre il menu Condividi (→ "Salva su File"), su Mac lo scarica. */
export async function salvaFile(nome: string, contenuto: string) {
  const blob = new Blob([contenuto], { type: 'application/json' });
  const file = new File([blob], nome, { type: 'application/json' });
  if (touch() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: nome });
      return;
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

/** Chiede all'utente di scegliere un file e ne restituisce il testo */
export function scegliFile(accept: string): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.style.display = 'none';
    input.addEventListener('change', () => { resolve(input.files?.[0] ?? null); input.remove(); });
    input.addEventListener('cancel', () => { resolve(null); input.remove(); });
    document.body.appendChild(input);
    input.click();
  });
}

/** Ridimensiona una foto (max 1280px) e la restituisce come JPEG data: URL */
export async function fotoComeDataUrl(file: File, lato = 1280): Promise<string> {
  const bmp = await createImageBitmap(file);
  const scala = Math.min(1, lato / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scala);
  c.height = Math.round(bmp.height * scala);
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.75);
}

let timerToast = 0;
export function toast(msg: string, ms = 2600) {
  const el = document.getElementById('toast')!;
  el.textContent = msg;
  el.classList.add('visibile');
  clearTimeout(timerToast);
  timerToast = window.setTimeout(() => el.classList.remove('visibile'), ms);
}

export function dataFile() {
  return oggiISO();
}
