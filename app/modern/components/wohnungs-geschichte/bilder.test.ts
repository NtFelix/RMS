/** @jest-environment node */
import { readFileSync, readdirSync } from "node:fs"
import { liesPng as liesDatei } from "@/__tests__/utils/png"
import { repoPath } from "@/__tests__/utils/repo-files"
import { EIGENES_HAUS, EINRICHTUNGEN, HAEUSER, NEUE_MIETER, WOHNUNGEN } from "./daten"

// Die Modellhäuser sind nach haeuser.json gezeichnet. Wer Maße oder Fenster ändert, muss
// scripts/generate-wohnungs-geschichte.mjs laufen lassen, sonst leuchtet das Licht neben den Scheiben.
const ORDNER = "app/modern/components/wohnungs-geschichte"
const liesPng = (name: string) => liesDatei(repoPath(ORDNER, `${name}.png`))
const css = readFileSync(repoPath(ORDNER, "wohnungs-geschichte.module.css"), "utf8")

const FASSUNGEN = [
  { fassung: "dunkel", ordner: "", scheibe: ["#2c3e50", "#2c3e50"] },
  // Rollladen: oben eine helle, unten eine dunkle Lamelle
  { fassung: "hell", ordner: "tag/", scheibe: ["#8b9aab", "#43566b"] },
]

describe.each(FASSUNGEN)("Wohnungs-Geschichte $fassung: Bilder, Daten und CSS passen zusammen", ({ ordner, scheibe }) => {
  const lies = (name: string) => liesPng(ordner + name)

  it.each(HAEUSER.map((haus, i) => [haus.name, haus, i] as const))("zeichnet %s mit leeren Fenstern genau unter dem Licht", (_, haus, i) => {
    const bild = lies(`haus-${i}`)
    expect([bild.breite, bild.hoehe]).toEqual([haus.breite, haus.hoehe])
    const rahmen = "#ffffff"
    for (const [x, y] of haus.fenster) {
      expect([bild.farbe(x, y), bild.farbe(x + 6, y + 7)]).toEqual(scheibe)
      expect([bild.farbe(x - 1, y - 1), bild.farbe(x + 7, y + 8)]).toEqual([rahmen, rahmen])
    }
  })

  it("legt die leere Wohnung deckungsgleich über die bewohnten", () => {
    const leer = lies("wohnung-leer")
    // Die Wohnung, die zu Beginn frei ist, hat kein eigenes Bild
    for (const name of [...WOHNUNGEN.flatMap((w, nr) => (w.mieter ? [`wohnung-${nr}`] : [])), "wohnung-neu"]) {
      const bild = lies(name)
      expect([bild.breite, bild.hoehe]).toEqual([leer.breite, leer.hoehe])
    }
    expect(css).toContain(`aspect-ratio: ${leer.breite} / ${leer.hoehe};`)
  })

  it("hat für jeden Mieter eine Figur und für jede Einrichtung fünf Stufen im Zimmermaß", () => {
    const [figuren, einrichtung, leer] = ["figuren", "einrichtung", "wohnung-leer"].map(lies)
    const anzahl = figuren.hoehe / 30
    const vergeben = [...WOHNUNGEN.flatMap((w) => w.mieter ?? []), ...NEUE_MIETER].map((m) => m.figur)
    expect(vergeben).toEqual([...Array(anzahl).keys()])
    expect(css).toContain(`calc(var(--figur) * 100% / ${anzahl - 1}) / 500% ${anzahl * 100}%`)
    expect([einrichtung.breite, einrichtung.hoehe]).toEqual([EINRICHTUNGEN * leer.breite, 5 * leer.hoehe])
  })

  it("verwendet jedes Bild im Ordner und nur vorhandene", () => {
    const verwendet = [...css.matchAll(/url\('\.\/(tag\/)?([\w-]+\.png)'\)/g)].filter(([, tag = ""]) => tag === ordner).map((treffer) => treffer[2])
    expect([...new Set(verwendet)].sort()).toEqual(readdirSync(repoPath(ORDNER, ordner)).filter((name) => name.endsWith(".png")).sort())
  })
})

describe("Wohnungs-Geschichte: Daten und Verhalten im CSS", () => {
  it("führt die leeren Wohnungen des eigenen Hauses nur in WOHNUNGEN", () => {
    expect(HAEUSER[EIGENES_HAUS].leer).toEqual([])
    expect(HAEUSER[EIGENES_HAUS].fenster).toHaveLength(WOHNUNGEN.length)
    expect(WOHNUNGEN.filter((w) => !w.mieter)).toHaveLength(1)
  })

  it("hält bei reduzierter Bewegung Aufzug, Bahn, Licht und Umzüge an", () => {
    const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"))
    expect(block).toMatch(/\.kabine\s*{\s*position: relative;/)
    expect(block).toMatch(/\.bahn\s*{\s*transform: translateX\(calc\(134 \* var\(--p\)\)\);/)
    expect(block).toMatch(/\.fenster,\s*\.dunkel\s*{\s*transition: none;/)
    expect(block).toMatch(/\.umzug,\s*\.umzug \*\s*{\s*animation: none !important;/)
  })
})
