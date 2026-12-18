import fs from "fs"
import path from "path"
import { listRepoFiles, REPO_ROOT, repoPath, sanitizeRepoRelativePath } from "./utils/repo-files"

describe("repo-files test helpers", () => {
  it("points REPO_ROOT at the repo root", () => {
    expect(fs.existsSync(path.join(REPO_ROOT, "package.json"))).toBe(true)
    expect(fs.existsSync(path.join(REPO_ROOT, "__tests__", "utils", "repo-files.ts"))).toBe(true)
  })

  describe("sanitizeRepoRelativePath", () => {
    it("keeps paths that stay inside the repo, normalized", () => {
      expect(sanitizeRepoRelativePath("components/ui")).toBe(path.join("components", "ui"))
      expect(sanitizeRepoRelativePath("components/ui/../dashboard")).toBe(path.join("components", "dashboard"))
      expect(sanitizeRepoRelativePath("..foo/bar")).toBe(path.join("..foo", "bar"))
    })

    it.each(["..", "../etc/passwd", "components/../../outside", "/etc/passwd"])("rejects %s", (relative) => {
      expect(() => sanitizeRepoRelativePath(relative)).toThrow("Path leaves the repo root")
    })
  })

  describe("repoPath", () => {
    it("joins segments below the repo root and drops empty ones", () => {
      expect(repoPath("components", "ui")).toBe(path.join(REPO_ROOT, "components", "ui"))
      expect(repoPath("", "components/ui", "../ui/separator.tsx")).toBe(
        path.join(REPO_ROOT, "components", "ui", "separator.tsx"),
      )
    })

    it("throws when the segments climb out of the repo", () => {
      expect(() => repoPath("components", "../../outside")).toThrow("Path leaves the repo root")
    })
  })

  describe("listRepoFiles", () => {
    it("lists matching files recursively as absolute, sorted paths", () => {
      const files = listRepoFiles("__tests__", (name) => name === "repo-files.ts")
      expect(files).toEqual([path.join(REPO_ROOT, "__tests__", "utils", "repo-files.ts")])
    })

    it("skips directories named in skipDirs", () => {
      expect(listRepoFiles("__tests__", (name) => name === "repo-files.ts", ["utils"])).toEqual([])
    })

    it("refuses a start directory outside the repo", () => {
      expect(() => listRepoFiles("..", () => true)).toThrow("Path leaves the repo root")
    })
  })
})
