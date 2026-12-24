/** @jest-environment node */
import { readFileSync, readdirSync } from "node:fs"
import { liesPng } from "@/__tests__/utils/png"
import { repoPath } from "@/__tests__/utils/repo-files"
import { wagenMitte, wagenStelle, WAGEN } from "../api-geschichte/daten"
import { FENSTER } from "../mcp-geschichte/daten"
import { HAEUSER } from "../startseiten-geschichte/daten"

// Knöpfe und Ausschnitte liegen auf festen Stellen der Bilder. Wer dort etwas verschiebt, muss das Skript
// scripts/generate-*-geschichte.mjs, daten.ts und das CSS zusammen ändern.
const pfad = (ordner: string, ...rest: string[]) => repoPath("app/modern/components", ordner, ...rest)
const css = (ordner: string, dateien = [`${ordner}.module.css`]) => dateien.map((datei) => readFileSync(pfad(ordner, datei), "utf8")).join("\n")

const SEITEN = [
  {
    ordner: "startseiten-geschichte",
    stil: css("startseiten-geschichte"),
    masse: { strasse: [640, 270], einzug: [640, 104], hofarbeit: [640, 104], rampe: [640, 104] },
    nurDunkel: { "strasse-nacht": [640, 270], "groesse-klein": [180, 150], "groesse-mittel": [180, 150], "groesse-gross": [180, 150], sonne: [35, 35], mond: [35, 35], uebergang: [320, 40] },
  },
  {
    ordner: "preis-geschichte",
    stil: css("preis-geschichte", ["preis-geschichte.module.css", "tarifhaus.module.css"]),
    masse: {
      baustelle: [800, 252],
      "haus-dunkel": [158, 140],
      "haus-hell": [158, 140],
      "haus-dach": [178, 34],
      "tarif-2": [132, 150],
      "tarif-5": [132, 150],
      "tarif-10": [132, 150],
      "tarif-25": [132, 150],
      schluessel: [640, 104],
    },
    nurDunkel: { zeichen: [168, 24] },
  },
  {
    ordner: "mcp-geschichte",
    stil: css("mcp-geschichte"),
    masse: { "klingel-zu": [640, 270], "klingel-offen": [640, 270], stecker: [640, 92], "tuer-zu": [72, 88], "tuer-spalt": [72, 88], "tuer-auf": [72, 88] },
    nurDunkel: {},
  },
  {
    ordner: "api-geschichte",
    stil: css("api-geschichte"),
    masse: { gleis: [640, 270], hebel: [640, 100], "signal-beantragt": [72, 100], "signal-genehmigt": [72, 100], "signal-aktiv": [72, 100], "signal-pausiert": [72, 100] },
    nurDunkel: {},
  },
]

describe.each(SEITEN)("$ordner", ({ ordner, stil, masse, nurDunkel }) => {
  it.each([
    ["dunkel", "", { ...masse, ...nurDunkel }],
    ["hell", "tag/", masse],
  ])("hat alle Bilder für %s in den erwarteten Maßen und verwendet jedes davon", (_, tag, erwartet) => {
    const vorhanden = readdirSync(pfad(ordner, tag)).filter((name) => name.endsWith(".png"))
    const gemessen = Object.fromEntries(
      vorhanden.map((name) => {
        const { breite, hoehe } = liesPng(pfad(ordner, tag, name))
        return [name.replace(".png", ""), [breite, hoehe]]
      }),
    )
    expect(gemessen).toEqual(erwartet)

    const verwendet = [...stil.matchAll(/url\('\.\/(tag\/)?([\w-]+\.png)'\)/g)].filter(([, ordnerTeil = ""]) => ordnerTeil === tag).map((treffer) => treffer[2])
    expect([...new Set(verwendet)].sort()).toEqual(vorhanden.sort())
  })
})

describe("Knöpfe im Bild", () => {
  it.each([
    ["Häuser der Straße", HAEUSER.map(({ stelle }) => stelle)],
    ["Fenster am Haus", FENSTER.map(({ stelle }) => stelle)],
    ["Wagen des Zugs", WAGEN.map((_, i) => wagenStelle(i))],
  ])("%s liegen im Bild und überlappen sich nicht", (_, stellen) => {
    for (const [i, [l, t, b, h]] of stellen.entries()) {
      expect(l >= 0 && t >= 0 && l + b <= 640 && t + h <= 270).toBe(true)
      for (const [l2, t2, b2, h2] of stellen.slice(i + 1)) expect(l + b <= l2 || l2 + b2 <= l || t + h <= t2 || t2 + h2 <= t).toBe(true)
    }
  })

  it("Fenster zeigen offen etwas anderes als geschlossen", () => {
    for (const tag of ["", "tag/"]) {
      const zu = liesPng(pfad("mcp-geschichte", tag, "klingel-zu.png"))
      const offen = liesPng(pfad("mcp-geschichte", tag, "klingel-offen.png"))
      for (const { stelle: [l, t, b, h] } of FENSTER) {
        let anders = 0
        for (let y = t; y < t + h; y++) for (let x = l; x < l + b; x++) if (zu.farbe(x, y) !== offen.farbe(x, y)) anders++
        expect(anders / (b * h)).toBeGreaterThan(0.8)
      }
    }
  })

  it("Handys fahren zur Mitte des gewählten Wagens", () => {
    WAGEN.forEach((_, i) => {
      const [links, , breite] = wagenStelle(i)
      expect(wagenMitte(i)).toBe(links + breite / 2)
    })
  })
})

it("Bewegungen im Bild stehen bei reduzierter Bewegung still", () => {
  const ruhig = (stil: string) => stil.slice(stil.indexOf("@media (prefers-reduced-motion: reduce)"))
  expect(ruhig(css("pixel-geschichte", ["seite.module.css"]))).toMatch(/\.film\s*{\s*transition: none;/)
  expect(ruhig(SEITEN[0].stil)).toMatch(/\.balken span\s*{\s*transition: none;/)
  expect(ruhig(SEITEN[1].stil)).toMatch(/\.stock span,\s*\.dach,\s*\.seil\s*{\s*transition: none;/)
  expect(ruhig(SEITEN[2].stil)).toMatch(/\.fenster span\s*{\s*transition: none;/)
})
