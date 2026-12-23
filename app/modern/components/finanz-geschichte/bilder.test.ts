/** @jest-environment node */
import { readFileSync } from "node:fs"
import { liesPng as liesDatei } from "@/__tests__/utils/png"
import { repoPath } from "@/__tests__/utils/repo-files"
import { MONATE } from "./daten"
import { FOKUS } from "../pixel-geschichte/mitfahren"
import szene from "./szene.json"

// Die Häuser und Keller sind nach buchungen.json gezeichnet. Wer Zahlen oder Maße ändert, muss
// scripts/generate-finanz-geschichte.mjs laufen lassen, sonst passen Bild, Beträge und Leitung nicht mehr zusammen.
const ORDNER = "app/modern/components/finanz-geschichte"
const liesPng = (name: string) => liesDatei(repoPath(ORDNER, `${name}.png`))
const css = readFileSync(repoPath(ORDNER, "finanz-geschichte.module.css"), "utf8")
const welt = readFileSync(repoPath("app/modern/components/pixel-geschichte/welt.module.css"), "utf8")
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
    expect(zeilenfarbe(strasse, 0)).toBe(/--himmel: (#[0-9a-f]{6});/.exec(welt)?.[1])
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

  it("legt die dunklen Scheiben im Büro genau auf die gemalten Lichter", () => {
    const licht = "#ffdc93"
    for (const [name, mitte, boden] of [["unterseite", 452, 232], ["unterseite-schmal", 320, 206]] as const) {
      expect(css).toContain(`--mitte: ${mitte};`)
      expect(css).toContain(`--boden: ${boden};`)
      const bild = liesPng(name)
      // Linke obere und rechte untere Ecke von zwei Fenstern, Tür, Dachfenster und Laterne
      for (const [x, y, b, h] of [[-22, -22, 10, 12], [11, -22, 10, 12], [-3, -18, 7, 8], [-7, -48, 15, 7], [35, -26, 5, 5]]) {
        expect(bild.farbe(mitte + x, boden + y)).toBe(licht)
        expect(bild.farbe(mitte + x + b - 1, boden + y + h - 1)).toBe(licht)
      }
    }
  })

  it("malt keine Kapsel in die Stationen, weil dort die bewegliche liegt", () => {
    const [flur, post] = [liesPng("flur"), liesPng("posteingang")]
    const gelb = ["#ffdc93", "#f7c062"]
    for (let x = 186; x < 206; x++) for (let y = 56; y < 96; y++) expect(gelb).not.toContain(flur.farbe(x, y))
    for (let x = 180; x < 213; x++) for (let y = 285; y < 305; y++) expect(gelb).not.toContain(post.farbe(x, y))
    // Das Rohr im Hausflur ist ab dem Einwurf offen und trifft genau auf den Schacht darunter
    for (let y = 70; y < 96; y++) expect(flur.farbe(193, y)).toBe("#0a0f22")
    expect(liesPng("schacht-1").farbe(317, 36)).toBe("#0a0f22")
  })

  // dvh, weil window.innerHeight auf Handys mit der Adressleiste schrumpft und vh nicht
  it("lässt die Kapsel im CSS auf derselben Höhe mitfahren wie in mitfahren.ts", () => {
    expect(Number(/--fokus-hoehe: (\d+)dvh;/.exec(welt)?.[1]) / 100).toBeCloseTo(FOKUS)
  })

  it("stellt bei reduzierter Bewegung alles ans Ziel und hält Übergänge an", () => {
    const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"))
    expect(block).toMatch(/\.glut\s*{\s*transform: none;/)
    expect(block).toMatch(/\.kapsel\s*{\s*position: relative;/)
    expect(css).not.toContain("@keyframes")
    expect(block).toMatch(/\.fuellung\s*{\s*transition: none;/)
  })
})
