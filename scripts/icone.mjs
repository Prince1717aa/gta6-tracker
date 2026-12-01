// Genera le icone PNG dell'app da public/icone/icona.svg (serve solo se cambi l'icona).
import sharp from 'sharp';
const src = 'public/icone/icona.svg';
const out = 'public/icone/';
await sharp(src).resize(192, 192).png().toFile(out + 'icona-192.png');
await sharp(src).resize(512, 512).png().toFile(out + 'icona-512.png');
// iOS: icona senza trasparenza, gli angoli li arrotonda il telefono
const piena = async (n) => sharp({ create: { width: n, height: n, channels: 4, background: '#0b0d12' } })
  .composite([{ input: Buffer.from(await sharp(src).resize(Math.round(n * 0.86)).png().toBuffer()), gravity: 'center' }]).png();
await (await piena(180)).toFile(out + 'apple-touch-icon.png');
await (await piena(512)).toFile(out + 'icona-maskable-512.png');
console.log('Icone generate.');
