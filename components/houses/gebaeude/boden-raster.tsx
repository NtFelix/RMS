import { useId } from "react";
import { cn } from "@/lib/utils";

const RASTER = 26;

/** Lageplan-Raster in der Bodenebene der Zeichnungen (Isometrie, 2 zu 1). Reine Dekoration. */
export function BodenRaster({ className }: { className?: string }) {
  const id = useId();
  return (
    <svg aria-hidden="true" className={cn("pointer-events-none absolute inset-0 size-full text-foreground", className)}>
      <defs>
        <pattern id={id} width={RASTER} height={RASTER} patternUnits="userSpaceOnUse" patternTransform="matrix(0.894 0.447 -0.894 0.447 0 0)">
          <path d={`M0 0H${RASTER}M0 0V${RASTER}`} fill="none" stroke="currentColor" strokeOpacity={0.13} strokeWidth={1} />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
