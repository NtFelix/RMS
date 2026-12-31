/** @jest-environment node */
import { readFileSync } from "node:fs"
import { liesPng as liesDatei } from "@/__tests__/utils/png"
import { repoPath } from "@/__tests__/utils/repo-files"
import szene from "./szene.json"

// Bilder, Maße und CSS hängen zusammen: Wer die Szene ändert, muss scripts/generate-footer-szene.mjs laufen lassen
// und die beiden Randfarben im CSS nachziehen. Sonst rutscht der Rauch vom Schornstein oder es entstehen Farbkanten.
const ORDNER = "app/modern/components/footer-szene"
const liesPng = (datei: string) => liesDatei(repoPath(ORDNER, datei))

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
