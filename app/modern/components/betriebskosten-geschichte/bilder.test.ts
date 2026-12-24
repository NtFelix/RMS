/** @jest-environment node */
import { readFileSync, readdirSync } from "node:fs"
import { liesPng as liesDatei } from "@/__tests__/utils/png"
import { repoPath } from "@/__tests__/utils/repo-files"
import { STATIONEN, VERTIPPT, WARNSCHWELLE } from "./daten"

// Knöpfe, Laufband und Warnlampe liegen auf festen Stellen der Bilder. Wer dort etwas verschiebt, muss
// scripts/generate-betriebskosten-geschichte.mjs, daten.ts und das CSS zusammen ändern.
const ORDNER = "app/modern/components/betriebskosten-geschichte"
const liesPng = (name: string) => liesDatei(repoPath(ORDNER, `${name}.png`))
const css = readFileSync(repoPath(ORDNER, "betriebskosten-geschichte.module.css"), "utf8")

describe.each([
  { fassung: "dunkel", ordner: "" },
  { fassung: "hell", ordner: "tag/" },
])("Abrechnungsfabrik $fassung: Bilder und CSS passen zusammen", ({ ordner }) => {
  const lies = (name: string) => liesPng(ordner + name)

  it("zeichnet die Fabrik in den Maßen der Szene mit den Maschinen über den Knöpfen", () => {
    const fabrik = lies("fabrik")
    expect([fabrik.breite, fabrik.hoehe]).toEqual([640, 270])
    expect(css).toContain("--px: calc(100vw / 640);")
    expect(css).toContain("height: calc(270 * var(--px));")
    // Über jedem Knopf läuft das Band
    for (const { x } of STATIONEN) expect(fabrik.farbe(x, 185)).toBe("#43566a")
  })

  it.each([["pruefstand", 92], ["briefkaesten", 96]])("zeichnet %s so breit und hoch wie im CSS", (name, hoehe) => {
    const bild = lies(name)
    expect([bild.breite, bild.hoehe]).toEqual([408, hoehe])
    expect(css).toContain(`.${name} {\n  height: calc(${hoehe} * var(--p));`)
  })

  it("legt die Warnlampe genau auf die Lampe des auffälligen Zählers", () => {
    const { hoehe, farbe } = lies("pruefstand")
    const links = 74 + VERTIPPT * 44 - 2
    const [, x, unten] = css.match(/left: calc\(50% \+ \((\d+) - 204\)[^}]*?bottom: calc\((\d+) \*/)!.map(Number)
    expect(x).toBe(links)
    const oben = hoehe - unten - 5
    expect([farbe(x, oben), farbe(x + 4, oben + 4)]).toEqual(["#2c3e50", "#2c3e50"])
    expect([farbe(x - 1, oben - 1), farbe(x + 5, oben + 5)]).toEqual(["#5c6f84", "#5c6f84"])
  })

  it("verwendet jedes Bild im Ordner und nur vorhandene", () => {
    const verwendet = [...css.matchAll(/url\('\.\/(tag\/)?([\w-]+\.png)'\)/g)].filter(([, tag = ""]) => tag === ordner).map((treffer) => treffer[2])
    expect([...new Set(verwendet)].sort()).toEqual(readdirSync(repoPath(ORDNER, ordner)).filter((name) => name.endsWith(".png")).sort())
  })
})

it("hält bei reduzierter Bewegung Band, Umschlag und Übergänge an", () => {
  const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"))
  expect(block).toMatch(/\.halle,\s*\.fuellung,\s*\.balken span\s*{\s*transition: none;/)
  expect(block).toMatch(/\.rechnung,\s*\.brief\s*{\s*animation: none;/)
})

it("nennt dieselbe Warnschwelle wie die App beim Eintragen eines Zählerstands", () => {
  const modal = readFileSync(repoPath("components/meters/ablesungen-modal.tsx"), "utf8")
  expect(modal).toContain(`if (changePercent > ${WARNSCHWELLE * 100}) {`)
})
