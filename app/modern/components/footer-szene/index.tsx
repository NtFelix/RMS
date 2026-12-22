import styles from "./footer-szene.module.css"
import szene from "./szene.json"

type Vars = React.CSSProperties & Record<`--${string}`, string | number>

/** Klasse für den Bereich um Himmel, Szene und Boden; legt Farben und Pixelgröße fest. */
export const nachtKlasse = styles.nacht

const masse: Vars = {
  "--breite": szene.breite,
  "--hoehe": szene.hoehe,
  "--mond": szene.mond,
  "--rauch-breite": szene.rauch.breite,
  "--rauch-hoehe": szene.rauch.hoehe,
  "--rauch-bilder": szene.rauch.bilder,
}

// Die äußeren Kacheln sind nur auf Bildschirmen breiter als eine Szene zu sehen
const KACHELN = [-1, 0, 1]

/** Sternenhimmel hinter den Links. Das umgebende Element muss positioniert sein und die Szene enthalten. */
export function FooterSterne() {
  return (
    <div aria-hidden="true" style={masse}>
      <div className={styles.sterne} />
      <div className={`${styles.sterne} ${styles.funkelt}`} />
    </div>
  )
}

/** Pixel-Häuser bei Nacht mit Mond und aufsteigendem Rauch. Reine Dekoration, bewegt sich nur per CSS. */
export function FooterSzene() {
  return (
    <div aria-hidden="true" data-testid="footer-szene" className={styles.szene} style={masse}>
      {KACHELN.map((nr) => (
        <div key={nr} className={styles.kachel} style={{ "--nr": nr } as Vars}>
          {nr === 0 && <div className={styles.mond} />}
          {szene.schornsteine.map(({ x, y }, i) => (
            <div
              key={x}
              className={styles.rauch}
              // Negativer Versatz: jeder Schornstein raucht von Anfang an, aber nicht im Gleichtakt
              style={{ "--x": x, "--y": y, "--versatz": `${-1.7 * i}s` } as Vars}
            />
          ))}
        </div>
      ))}
    </div>
  )
}
