import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { LOGO_PNG_URL, LOGO_URL } from "@/lib/constants"
import { metadata } from "@/app/layout"

jest.mock("next/font/google", () => ({ Inter: () => ({ className: "inter" }) }))

const inPublic = (pfad: string) => join(process.cwd(), "public", pfad)

describe("Mietevo-Zeichen", () => {
  it("liegt an allen Stellen, auf die App, Metadaten und schema.org verweisen", () => {
    const icons = metadata.icons as { icon: { url: string }[]; apple: string }
    const pfade = [LOGO_URL, new URL(LOGO_PNG_URL).pathname, icons.apple, ...icons.icon.map((i) => i.url)]
    expect(pfade.filter((p) => !existsSync(inPublic(p)))).toEqual([])
  })

  it("nutzt in SVG und Komponente dieselben Formen", () => {
    const zeichen = JSON.parse(readFileSync(join(process.cwd(), "components/brand/mietevo-zeichen.json"), "utf8"))
    const svg = readFileSync(inPublic(LOGO_URL), "utf8")
    for (const form of [...zeichen.haus, zeichen.farbe, zeichen.klein]) expect(svg).toContain(form)
  })

  it("hat für gespeicherte App-Freigaben eine absolute Adresse", () => {
    // Die Einstellungen zeigen gespeicherte Symbole nur mit https an, ein relativer Pfad fiele auf das Ersatzsymbol zurück
    expect(LOGO_PNG_URL).toMatch(/^https?:\/\//)
  })
})
