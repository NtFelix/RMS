/** @jest-environment node */
import { readFileSync } from "node:fs"
import { liesPng as liesDatei } from "@/__tests__/utils/png"
import { repoPath } from "@/__tests__/utils/repo-files"
import { MONATE } from "./daten"
import szene from "./szene.json"

// Die Häuser und Keller sind nach buchungen.json gezeichnet. Wer Zahlen oder Maße ändert, muss
// scripts/generate-finanz-geschichte.mjs laufen lassen, sonst passen Bild, Beträge und Leitung nicht mehr zusammen.
const ORDNER = "app/modern/components/finanz-geschichte"
const liesPng = (name: string) => liesDatei(repoPath(ORDNER, `${name}.png`))
const css = readFileSync(repoPath(ORDNER, "finanz-geschichte.module.css"), "utf8")
const SCHICHTEN = [...css.matchAll(/\.schicht\d { background-color: (#[0-9a-f]{6});/g)].map((treffer) => treffer[1])

/** Häufigste Farbe einer Bildzeile; einzelne Steinchen und das Rohr zählen so nicht mit. */
function zeilenfarbe({ breite, farbe }: ReturnType<typeof liesPng>, y: number) {
  const anzahl = new Map<string, number>()
  for (let x = 0; x < breite; x++) anzahl.set(farbe(x, y), (anzahl.get(farbe(x, y)) ?? 0) + 1)
  return [...anzahl].sort((a, b) => b[1] - a[1])[0][0]
}

describe("Finanz-Geschichte: Bilder, Buchungen und CSS passen zusammen", () => {
  const strasse = liesPng("strasse")

  it("hat die Bildgröße aus szene.json", () => {
    expect([strasse.breite, strasse.hoehe]).toEqual([szene.breite, szene.hoehe])
  })

  it.each(MONATE.map((m, i) => [m.monat, m, i] as const))("zeichnet %s so hoch und tief wie die Buchungen", (_, monat, i) => {
    const mitte = szene.ersterMonat + i * szene.abstand
    const first = szene.grund - Math.round(monat.einnahmen * szene.skala)
    const kellerboden = szene.grund + Math.round(monat.ausgaben * szene.skala)
    const [dachkante, kellerwand] = ["#354258", "#aab4be"]
    expect(strasse.farbe(mitte, first)).toBe(dachkante)
    expect(strasse.farbe(mitte, first - 1)).not.toBe(dachkante)
    expect(strasse.farbe(mitte - 10, kellerboden)).toBe(kellerwand)
    expect(strasse.farbe(mitte - 10, kellerboden + 1)).not.toBe(kellerwand)
  })

  it("geht ohne Farbkante von der Straße durch die Schächte bis in die Nacht über", () => {
    expect(zeilenfarbe(strasse, 0)).toBe(/--himmel: (#[0-9a-f]{6});/.exec(css)?.[1])
    expect(zeilenfarbe(strasse, szene.hoehe - 1)).toBe(SCHICHTEN[0])
    for (let nr = 0; nr < 4; nr++) {
      const schacht = liesPng(`schacht-${nr}`)
      expect(zeilenfarbe(schacht, 0)).toBe(SCHICHTEN[nr])
      expect(zeilenfarbe(schacht, schacht.hoehe - 1)).toBe(SCHICHTEN[nr + 1])
    }
    for (const name of ["unterseite", "unterseite-schmal"]) expect(zeilenfarbe(liesPng(name), 0)).toBe(SCHICHTEN[4])
  })

  it("lässt das Rohr in jedem Schacht in der Mitte laufen", () => {
    const rohr = liesPng("schacht-0")
    for (let nr = 1; nr < 4; nr++) {
      const schacht = liesPng(`schacht-${nr}`)
      for (let x = 316; x <= 324; x++) expect(schacht.farbe(x, 36)).toBe(rohr.farbe(x, 36))
    }
  })

  it("hält Kapsel und Übergänge bei reduzierter Bewegung an", () => {
    const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"))
    expect(block).toMatch(/\.kapsel\s*{\s*animation: none;/)
    expect(block).toMatch(/\.fuellung\s*{\s*transition: none;/)
  })
})
