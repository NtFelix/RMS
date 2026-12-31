import { readFileSync } from "node:fs"
import { inflateSync } from "node:zlib"

/** Liest die Palettenbilder der Generatoren in scripts/ (8 Bit je Pixel, ohne Zeilenfilter). */
export function liesPng(datei: string) {
  const roh = readFileSync(datei)
  const bloecke = new Map<string, Buffer>()
  for (let i = 8; i < roh.length; ) {
    const laenge = roh.readUInt32BE(i)
    bloecke.set(roh.toString("latin1", i + 4, i + 8), roh.subarray(i + 8, i + 8 + laenge))
    i += laenge + 12
  }
  const [breite, hoehe] = [bloecke.get("IHDR")!.readUInt32BE(0), bloecke.get("IHDR")!.readUInt32BE(4)]
  const zeilen = inflateSync(bloecke.get("IDAT")!)
  const index = (x: number, y: number) => zeilen[y * (breite + 1) + 1 + x]
  const farbe = (x: number, y: number) => `#${bloecke.get("PLTE")!.subarray(index(x, y) * 3, index(x, y) * 3 + 3).toString("hex")}`
  return { breite, hoehe, index, farbe }
}
