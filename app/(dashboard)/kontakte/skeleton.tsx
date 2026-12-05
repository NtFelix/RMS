import { ShellPageSkeleton } from "@/components/dashboard/shell/page-skeleton";

// Suspense-Fallback und loading.tsx: gleiche Rail-Abschnitte, Top-Bar und Zeilenhöhe wie client-wrapper.tsx.
export function KontakteSkeleton() {
  return (
    <ShellPageSkeleton
      label="Kontakte werden geladen"
      title="Kontakte"
      rail={[{ label: "Rollen", items: 4 }]}
    />
  );
}
