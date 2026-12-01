// "npm run deploy": controlla i dati, prova il build e invia tutto a GitHub.
// La pubblicazione vera la fa GitHub da solo (vedi .github/workflows/pubblica.yml).
import { execSync } from 'node:child_process';

const esegui = (cmd, opzioni = {}) => execSync(cmd, { stdio: 'inherit', ...opzioni });
const leggi = (cmd) => execSync(cmd, { encoding: 'utf8' }).trim();

try {
  console.log('1/3 Controllo i dati e preparo l\'app…');
  esegui('npm run build');
} catch {
  console.error('\n❌ Il build non è riuscito: leggi i messaggi qui sopra. Niente è stato pubblicato.');
  process.exit(1);
}

try {
  leggi('git rev-parse --is-inside-work-tree');
} catch {
  console.error('\n❌ Questa cartella non è collegata a GitHub (manca git). Vedi il README, sezione "Pubblicare".');
  process.exit(1);
}

console.log('\n2/3 Salvo le modifiche…');
esegui('git add -A');
if (leggi('git status --porcelain') === '') {
  console.log('   Nessuna modifica da pubblicare.');
} else {
  const data = new Date().toLocaleString('it-IT');
  esegui(`git commit -m "Aggiornamento del ${data}"`);
}

console.log('\n3/3 Invio a GitHub…');
try {
  esegui('git push');
} catch {
  console.error('\n❌ Invio a GitHub non riuscito. Controlla la connessione e di aver fatto l\'accesso a GitHub.');
  process.exit(1);
}
console.log('\n✅ Fatto! GitHub pubblicherà la nuova versione in 1–3 minuti.');
console.log('   Sull\'iPhone, apri l\'app: comparirà "Nuova versione disponibile" → tocca "Aggiorna".');
