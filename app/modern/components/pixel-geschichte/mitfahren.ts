/** Auf dieser Höhe im Fenster fahren Kapsel (Finanzen), Aufzug (Wohnungen) und Rechnung (Betriebskosten) mit. Dieselbe Zahl steht als --fokus-hoehe im CSS. */
export const FOKUS = 0.55
/** Wie weit die Kapsel beim Scrollen höchstens nachhängt, als Anteil der Fensterhöhe */
const NACHLAUF_MAX = 0.09
/** Je größer, desto träger folgt die Kapsel (Millisekunden) */
const TRAEGHEIT = 120

/** `fokus`: Höhe der Kapsel im Fenster. `nachlauf`: Abstand zu ihrer Ruhelage, beim Runterscrollen negativ. Beides in Pixeln. */
type Mitfahrer = (fokus: number, nachlauf: number) => void

const mitfahrer = new Set<Mitfahrer>()
let nachlauf = 0
let schwung = 0
let bild = 0
let letztesY = 0
let letzteZeit = 0

const melden = () => mitfahrer.forEach((m) => m(window.innerHeight * FOKUS + nachlauf, nachlauf))

function gleiten(zeit: number) {
  const dauer = Math.min(64, Math.max(1, zeit - letzteZeit))
  const tempo = (window.scrollY - letztesY) / dauer
  const grenze = window.innerHeight * NACHLAUF_MAX
  const anteil = 1 - Math.exp(-dauer / TRAEGHEIT)
  // tanh bremst weich ab, statt an der Grenze hart stehen zu bleiben. Zweimal geglättet, damit auch der erste Ruck am
  // Mausrad weich ankommt.
  schwung += (-grenze * Math.tanh((tempo * 90) / grenze) - schwung) * anteil
  nachlauf += (schwung - nachlauf) * anteil
  letztesY = window.scrollY
  letzteZeit = zeit
  const amZiel = tempo === 0 && Math.abs(nachlauf) < 0.2 && Math.abs(schwung) < 0.2
  if (amZiel) nachlauf = schwung = 0
  bild = amZiel ? 0 : requestAnimationFrame(gleiten)
  melden()
}

function beimScrollen() {
  melden()
  if (bild || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return
  letzteZeit = performance.now()
  bild = requestAnimationFrame(gleiten)
}

/** Meldet sofort, bei jeder Änderung des Ausschnitts und solange die Kapsel ausgleitet. Zum direkten Zurückgeben aus useEffect. */
export function mitfahren(neu: Mitfahrer) {
  if (!mitfahrer.size) {
    letztesY = window.scrollY
    window.addEventListener("scroll", beimScrollen, { passive: true })
    window.addEventListener("resize", melden)
  }
  mitfahrer.add(neu)
  neu(window.innerHeight * FOKUS + nachlauf, nachlauf)
  return () => {
    mitfahrer.delete(neu)
    if (mitfahrer.size) return
    window.removeEventListener("scroll", beimScrollen)
    window.removeEventListener("resize", melden)
    cancelAnimationFrame(bild)
    bild = nachlauf = schwung = 0
  }
}
