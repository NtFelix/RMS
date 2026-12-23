/**
 * Repo-scanning helpers for tests that read source files (import guards, class-name sweeps).
 *
 * Every path is built from a repo-relative path that passes `sanitizeRepoRelativePath` first, so a scan can never
 * leave the repo, whatever the segments contain. Directory segments come only from `readdirSync` entries.
 */
import fs from "fs"
import path from "path"

/** Absolute path of the repo root (this file lives in __tests__/utils). */
export const REPO_ROOT = path.resolve(__dirname, "../..")

/**
 * Normalizes a repo-relative path and throws if it is absolute or climbs out of the repo via "..".
 * The containment check runs before the path is joined to REPO_ROOT.
 */
export function sanitizeRepoRelativePath(relative: string): string {
  const normalized = path.normalize(relative)
  const escapesRepo = normalized === ".." || normalized.startsWith(`..${path.sep}`)
  if (path.isAbsolute(normalized) || escapesRepo) {
    throw new Error(`Path leaves the repo root: ${relative}`)
  }
  return normalized
}

/** Absolute path for repo-relative segments, joined with "/" (empty segments are dropped). */
export function repoPath(...segments: string[]): string {
  return path.join(REPO_ROOT, sanitizeRepoRelativePath(segments.filter(Boolean).join("/")))
}

/**
 * Absolute paths of all files below a repo-relative directory whose name passes `include`,
 * skipping directories named in `skipDirs`.
 */
export function listRepoFiles(
  relativeDir: string,
  include: (fileName: string) => boolean,
  skipDirs: readonly string[] = [],
): string[] {
  const files: string[] = []
  const pending = [relativeDir]
  while (pending.length > 0) {
    const current = pending.pop() as string
    for (const entry of fs.readdirSync(repoPath(current), { withFileTypes: true })) {
      if (skipDirs.includes(entry.name)) continue
      if (entry.isDirectory()) pending.push(`${current}/${entry.name}`)
      else if (include(entry.name)) files.push(repoPath(current, entry.name))
    }
  }
  return files.sort()
}
