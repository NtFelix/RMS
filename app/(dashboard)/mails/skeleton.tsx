import { ShellPageSkeleton } from "@/components/dashboard/shell/page-skeleton"

// Suspense fallback of page.tsx and loading.tsx: same rail sections, top bar and row height as client-wrapper.tsx.
export function MailsSkeleton() {
  return (
    <ShellPageSkeleton
      label="E-Mails werden geladen"
      title="E-Mails"
      rail={[
        { label: "Ordner", items: 5 },
        { label: "Kennzahlen", stats: 3 },
      ]}
      avatar
    />
  )
}
