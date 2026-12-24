/**
 * @jest-environment node
 */
import fs from "node:fs"
import path from "node:path"
import { ROUTES } from "@/lib/constants"
import { SIDEBAR_MODULE_MAP } from "@/components/dashboard/sidebar-nav-config"
import { getNavItemId } from "@/components/dashboard/sidebar-utils"
import { TOUR_STEPS, getTourSteps } from "./onboarding-steps"

// The tour points to elements of other components by selector. Nothing but this test notices when one of them is
// renamed or removed: the tour would then wait for a button that never comes.
const root = path.resolve(__dirname, "..")
const source = ["app", "components"]
  .flatMap((dir) => fs.readdirSync(path.join(root, dir), { recursive: true, encoding: "utf8" }).map((file) => path.join(root, dir, file)))
  .filter((file) => /(?<!\.test)\.tsx?$/.test(file) && !file.includes(`${path.sep}onboarding${path.sep}`))
  .map((file) => fs.readFileSync(file, "utf8"))
  .join("\n")

// URLs of all pages: route groups like "(dashboard)" are not part of them
const pageUrls = fs
  .readdirSync(path.join(root, "app"), { recursive: true, encoding: "utf8" })
  .filter((file) => path.basename(file) === "page.tsx")
  .map((file) => `/${path.dirname(file).split(path.sep).filter((segment) => !segment.startsWith("(")).join("/")}`)

const completedSteps = new Set([...source.matchAll(/completeStep\(\s*["']([^"']+)["']/g)].map((match) => match[1]))

describe("Schritte der Einführung", () => {
  it.each(TOUR_STEPS.filter((step) => step.kind !== "finish").map((step) => [step.id, step.element]))(
    "%s: %s gibt es in der App",
    (_id, selector) => {
      const id = selector.match(/^#([\w-]+)$/)?.[1]
      const tour = selector.match(/^\[data-tour="([\w-]+)"\]$/)?.[1]
      // As a JSX attribute, or as the default of a prop that ends up in the attribute
      const pattern = id ? `(\\bid=|TRIGGER_ID = )["']${id}["']` : `["']?data-tour["']?\\s*[:=]\\s*["']${tour}["']`
      expect(source).toMatch(new RegExp(pattern))
    },
  )

  it("endet beim Dashboard-Eintrag der Navigation", () => {
    expect(TOUR_STEPS.at(-1)).toMatchObject({ kind: "finish", path: ROUTES.HOME, element: `#${getNavItemId(ROUTES.HOME)}` })
  })

  it("wird von der App bei jedem Schritt weitergeschaltet und kennt jeden gemeldeten Schritt", () => {
    expect([...completedSteps].sort()).toEqual(TOUR_STEPS.map((step) => step.id).sort())
  })

  it("führt nur auf vorhandene Seiten und zu bekannten Modulen", () => {
    for (const step of TOUR_STEPS) {
      if (step.path) expect(pageUrls).toContain(step.path)
      if (step.kind === "action") expect(SIDEBAR_MODULE_MAP[step.path as string]).toBe(step.module)
    }
  })

  it("beginnt jedes Kapitel mit einer Aktion, damit der Rücksprung dorthin möglich ist", () => {
    const first = new Map(TOUR_STEPS.toReversed().map((step) => [step.chapter, step]))
    for (const step of first.values()) expect(step.kind).not.toBe("form")
  })
})

describe("getTourSteps", () => {
  it("zeigt ohne Einschränkung alle Schritte", () => {
    expect(getTourSteps(null)).toEqual(TOUR_STEPS)
  })

  it("lässt Kapitel samt Formular weg, wenn das Modul nicht freigegeben ist", () => {
    const chapters = new Set(getTourSteps(new Set(["wohnungen", "mieter"])).map((step) => step.chapter))
    expect([...chapters]).toEqual(["wohnung", "zaehler", "mieter", "abschluss"])
  })

  it("behält ohne freigegebenes Modul nur den Abschluss", () => {
    expect(getTourSteps(new Set()).map((step) => step.kind)).toEqual(["finish"])
  })
})
