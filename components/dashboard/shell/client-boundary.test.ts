/**
 * Guard for the server/client boundary of the shell and the dashboard pages.
 *
 * A server file (no "use client": loading.tsx, skeleton.tsx, page.tsx, the shell skeletons) may render components
 * from a "use client" module, but any other value imported from there (a class string, a constant, a helper) is a
 * client reference on the server, not the value. Jest resolves the real module, so a unit test never notices; this
 * guard reads the import statements instead. Shared values belong in a file without "use client"
 * (e.g. dashboard-layout-classes.ts).
 */
import fs from "fs"
import path from "path"

const ROOT = path.resolve(__dirname, "../../..")
const SCAN_DIRS = ["app/(dashboard)", "components/dashboard/shell"]
const EXTENSIONS = [".tsx", ".ts", "/index.tsx", "/index.ts"]

const IMPORT_RE = /import\s+(type\s+)?\{([^}]*)\}\s+from\s+["']([^"']+)["']/g
const REEXPORT_RE = /export\s+(type\s+)?\{([^}]*)\}\s+from\s+["']([^"']+)["']/g

// Components are PascalCase (RailSection, CSPNonceSync); constants (RAIL_STAT_STACKED_CLASS) and helpers (cn) are not
const isComponentName = (name: string) => /^[A-Z]/.test(name) && /[a-z]/.test(name)

function listFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) return listFiles(full)
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : []
  })
}

function resolveModule(fromFile: string, specifier: string): string | null {
  let base: string
  if (specifier.startsWith("@/")) base = path.join(ROOT, specifier.slice(2))
  else if (specifier.startsWith(".")) base = path.resolve(path.dirname(fromFile), specifier)
  else return null // packages: not ours to check
  for (const ext of ["", ...EXTENSIONS]) {
    const candidate = base + ext
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) return candidate
  }
  return null
}

const isClientModule = (source: string) => /^\s*["']use client["']/.test(source)

function specifiers(list: string): string[] {
  return list
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s && !s.startsWith("type "))
    .map((s) => s.split(/\s+as\s+/)[0].trim())
}

// Is `name` (imported from `file`) defined in a "use client" module, directly or through a barrel re-export?
function comesFromClientModule(file: string, name: string, seen = new Set<string>()): string | null {
  if (seen.has(file)) return null
  seen.add(file)
  const source = fs.readFileSync(file, "utf8")
  if (isClientModule(source)) return file
  for (const match of source.matchAll(REEXPORT_RE)) {
    if (match[1] || !specifiers(match[2]).includes(name)) continue
    const target = resolveModule(file, match[3])
    const origin = target && comesFromClientModule(target, name, seen)
    if (origin) return origin
  }
  return null
}

describe("server/client boundary", () => {
  it("server files import only components from \"use client\" modules, no other values", () => {
    const violations: string[] = []
    for (const dir of SCAN_DIRS) {
      for (const file of listFiles(path.join(ROOT, dir))) {
        const source = fs.readFileSync(file, "utf8")
        if (isClientModule(source)) continue
        for (const match of source.matchAll(IMPORT_RE)) {
          if (match[1]) continue // import type
          const target = resolveModule(file, match[3])
          if (!target) continue
          for (const name of specifiers(match[2])) {
            if (isComponentName(name)) continue
            const origin = comesFromClientModule(target, name)
            if (origin) violations.push(`${path.relative(ROOT, file)}: ${name} from ${path.relative(ROOT, origin)}`)
          }
        }
      }
    }
    expect(violations).toEqual([])
  })
})
