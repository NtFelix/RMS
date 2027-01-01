/**
 * Schreibt das Mietevo-Zeichen (Haus, dessen Fenster die Augen sind) als SVG, PNG und favicon.ico nach public/.
 *
 *   node scripts/generate-icons.mjs
 *
 * Die Formen stehen in components/brand/mietevo-zeichen.json, dieselbe Datei nutzt die Komponente MietevoIcon.
 * Bis 48 px füllt das Haus die Kachel stärker aus, sonst sind die Augen im Browser-Tab nicht zu erkennen.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const pfad = (p) => fileURLToPath(new URL(`../${p}`, import.meta.url));
const Z = JSON.parse(readFileSync(pfad('components/brand/mietevo-zeichen.json'), 'utf8'));

/** @param {{ klein?: boolean, eckig?: boolean }} art eckig: ohne runde Ecken, weil iOS die Kachel selbst abrundet */
function svg({ klein = false, eckig = false } = {}) {
  const haus = Z.haus.map((d, i) => `<path d="${d}"${i === 0 ? ` stroke="#fff" stroke-width="${Z.dachkante}" stroke-linejoin="round"` : ''}/>`).join('');
  const augen = Z.augen.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${Z.augenradius}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1600"><rect width="1600" height="1600"${eckig ? '' : ` rx="${Z.ecke}"`} fill="${Z.farbe}"/><g${klein ? ` transform="${Z.klein}"` : ''}><g fill="#fff">${haus}</g><g fill="${Z.farbe}">${augen}</g></g></svg>\n`;
}

const png = (groesse, art) => sharp(Buffer.from(svg(art)), { density: 300 }).resize(groesse, groesse).png({ compressionLevel: 9 }).toBuffer();

/** ICO mit PNG-Inhalt: 6 Byte Kopf, je Bild 16 Byte Verzeichnis, danach die PNG-Daten. */
function ico(bilder) {
  const kopf = Buffer.alloc(6 + 16 * bilder.length);
  kopf.writeUInt16LE(1, 2);
  kopf.writeUInt16LE(bilder.length, 4);
  let ort = kopf.length;
  bilder.forEach(({ groesse, daten }, i) => {
    const b = 6 + 16 * i;
    kopf.writeUInt8(groesse, b);
    kopf.writeUInt8(groesse, b + 1);
    kopf.writeUInt16LE(1, b + 4);
    kopf.writeUInt16LE(32, b + 6);
    kopf.writeUInt32LE(daten.length, b + 8);
    kopf.writeUInt32LE(ort, b + 12);
    ort += daten.length;
  });
  return Buffer.concat([kopf, ...bilder.map((b) => b.daten)]);
}

mkdirSync(pfad('public/icons'), { recursive: true });
writeFileSync(pfad('public/icons/mietevo.svg'), svg({ klein: true }));
for (const groesse of [192, 512]) writeFileSync(pfad(`public/icons/mietevo-${groesse}.png`), await png(groesse));
writeFileSync(pfad('public/icons/apple-touch-icon.png'), await png(180, { eckig: true }));

const favicon = [];
for (const groesse of [16, 32, 48]) favicon.push({ groesse, daten: await png(groesse, { klein: true }) });
writeFileSync(pfad('public/favicon.ico'), ico(favicon));
