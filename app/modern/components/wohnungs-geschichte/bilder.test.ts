/** @jest-environment node */
import { existsSync, readFileSync, readdirSync } from "node:fs"
import { liesPng as liesDatei } from "@/__tests__/utils/png"
import { repoPath } from "@/__tests__/utils/repo-files"
import { EIGENES_HAUS, HAEUSER, WOHNUNGEN } from "./daten"

// Die Modellhäuser sind nach haeuser.json gezeichnet. Wer Maße oder Fenster ändert, muss
// scripts/generate-wohnungs-geschichte.mjs laufen lassen, sonst leuchtet das Licht neben den Scheiben.
const ORDNER = "app/modern/components/wohnungs-geschichte"
const liesPng = (name: string) => liesDatei(repoPath(ORDNER, `${name}.png`))
const css = readFileSync(repoPath(ORDNER, "wohnungs-geschichte.module.css"), "utf8")

describe("Wohnungs-Geschichte: Bilder, Daten und CSS passen zusammen", () => {
  it.each(HAEUSER.map((haus, i) => [haus.name, haus, i] as const))("zeichnet %s mit dunklen Scheiben genau unter dem Licht", (_, haus, i) => {
    const bild = liesPng(`haus-${i}`)
    expect([bild.breite, bild.hoehe]).toEqual([haus.breite, haus.hoehe])
    const [rahmen, scheibe] = ["#ffffff", "#2c3e50"]
    for (const [x, y] of haus.fenster) {
      expect([bild.farbe(x, y), bild.farbe(x + 6, y + 7)]).toEqual([scheibe, scheibe])
      expect([bild.farbe(x - 1, y - 1), bild.farbe(x + 7, y + 8)]).toEqual([rahmen, rahmen])
    }
  })

  it("führt die leeren Wohnungen des eigenen Hauses nur in WOHNUNGEN", () => {
    expect(HAEUSER[EIGENES_HAUS].leer).toEqual([])
    expect(HAEUSER[EIGENES_HAUS].fenster).toHaveLength(WOHNUNGEN.length)
    // Mit einem Knopf und einem neuen Mieter kann nur eine Wohnung frei sein
    expect(WOHNUNGEN.filter((w) => !w.mieter)).toHaveLength(1)
  })

  it("legt die leere Wohnung deckungsgleich über die bewohnten", () => {
    const leer = liesPng("wohnung-leer")
    WOHNUNGEN.forEach((_, nr) => {
      const bild = liesPng(`wohnung-${nr}`)
      expect([bild.breite, bild.hoehe]).toEqual([leer.breite, leer.hoehe])
    })
    expect(css).toContain(`aspect-ratio: ${leer.breite} / ${leer.hoehe};`)
  })

  it("verwendet jedes Bild im Ordner und nur vorhandene", () => {
    const verwendet = [...css.matchAll(/url\('\.\/([\w-]+\.png)'\)/g)].map((treffer) => treffer[1])
    for (const name of verwendet) expect(existsSync(repoPath(ORDNER, name))).toBe(true)
    expect([...new Set(verwendet)].sort()).toEqual(readdirSync(repoPath(ORDNER)).filter((name) => name.endsWith(".png")).sort())
  })

  it("hält bei reduzierter Bewegung Aufzug, Bahn und Licht an", () => {
    const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"))
    expect(block).toMatch(/\.kabine\s*{\s*position: relative;/)
    expect(block).toMatch(/\.bahn\s*{\s*transform: translateX\(calc\(134 \* var\(--p\)\)\);/)
    expect(block).toMatch(/\.fenster,\s*\.dunkel\s*{\s*transition: none;/)
    expect(css).not.toContain("@keyframes")
  })
})
