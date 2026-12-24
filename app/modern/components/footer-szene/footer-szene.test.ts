/** @jest-environment node */
import { readFileSync } from "node:fs"
import { inflateSync } from "node:zlib"
import { repoPath } from "@/__tests__/utils/repo-files"
import szene from "./szene.json"

// Bilder, Maße und CSS hängen zusammen: Wer die Szene ändert, muss scripts/generate-footer-szene.mjs laufen lassen
// und die beiden Randfarben im CSS nachziehen. Sonst rutscht der Rauch vom Schornstein oder es entstehen Farbkanten.
const ORDNER = "app/modern/components/footer-szene"

/** Liest die Palettenbilder des Generators (8 Bit je Pixel, ohne Zeilenfilter). */
function liesPng(datei: string) {
  const roh = readFileSync(repoPath(ORDNER, datei))
  const bloecke = new Map<string, Buffer>()
  for (let i = 8; i < roh.length; ) {
    const laenge = roh.readUInt32BE(i)
    bloecke.set(roh.toString("latin1", i + 4, i + 8), roh.subarray(i + 8, i + 8 + laenge))
    i += laenge + 12
  }
  const [breite, hoehe] = [bloecke.get("IHDR")!.readUInt32BE(0), bloecke.get("IHDR")!.readUInt32BE(4)]
  const zeilen = inflateSync(bloecke.get("IDAT")!)
  const index = (x: number, y: number) => zeilen[y * (breite + 1) + 1 + x]
  const farbe = (x: number, y: number) => `#${bloecke.get("PLTE")!.subarray(index(x, y) * 3, index(x, y) * 3 + 3).toString("hex")}`
  return { breite, hoehe, index, farbe }
}

const css = readFileSync(repoPath(ORDNER, "footer-szene.module.css"), "utf8")
const himmel = /--himmel: (#[0-9a-f]{6});/.exec(css)?.[1]
const boden = /--boden: (#[0-9a-f]{6});/.exec(css)?.[1]

describe("Footer-Szene: Bilder, Maße und CSS passen zusammen", () => {
  const haeuser = liesPng("haeuser.png")
  const rauch = liesPng("rauch.png")

  it("hat die Bildgrößen aus szene.json", () => {
    expect([haeuser.breite, haeuser.hoehe]).toEqual([szene.breite, szene.hoehe])
    expect([rauch.breite, rauch.hoehe]).toEqual([szene.rauch.breite * szene.rauch.bilder, szene.rauch.hoehe])
    expect(liesPng("mond.png").breite).toBe(szene.mond)
  })

  it("geht oben und unten ohne Farbkante in den Footer über", () => {
    for (let x = 0; x < szene.breite; x++) {
      expect(haeuser.farbe(x, 0)).toBe(himmel)
      expect(haeuser.farbe(x, szene.hoehe - 1)).toBe(boden)
    }
  })

  it("zeichnet in jedem Einzelbild Rauch, damit die Schleife nicht flackert", () => {
    for (let bild = 0; bild < szene.rauch.bilder; bild++) {
      let pixel = 0
      for (let y = 0; y < rauch.hoehe; y++) for (let x = 0; x < szene.rauch.breite; x++) pixel += rauch.index(bild * szene.rauch.breite + x, y) > 0 ? 1 : 0
      expect(pixel).toBeGreaterThan(50)
    }
  })

  it("hält Rauch und Sterne bei reduzierter Bewegung an", () => {
    const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"))
    expect(block).toMatch(/\.rauch::before,\s*\.funkelt\s*{\s*animation: none;/)
  })
})
