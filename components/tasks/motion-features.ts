// Feature-Paket für LazyMotion im Aufgaben-Kalender, per dynamic import geladen (eigener Chunk): framer-motion
// steht nicht im ersten Bundle der Seite. domMax statt domAnimation, weil die Ansichts-Pille per layoutId wandert.
export { domMax as default } from "framer-motion"
