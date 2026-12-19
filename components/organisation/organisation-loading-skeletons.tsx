import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

function DetailCardSkeleton({
  title,
  description,
  rows = 3,
  contentClassName,
}: {
  title: string;
  description: string;
  rows?: number;
  contentClassName?: string;
}) {
  return (
    <Card className="rounded-[2rem] border border-zinc-200/50 shadow-xs dark:border-zinc-800/50">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg">{title}</CardTitle>
        <CardDescription className="text-xs">{description}</CardDescription>
      </CardHeader>
      <CardContent className={cn("space-y-3 pt-0", contentClassName)}>
        {Array.from({ length: rows }).map((_, index) => (
          <Skeleton key={index} className={index === 0 ? "h-10 w-full rounded-xl" : "h-8 w-full rounded-xl"} />
        ))}
      </CardContent>
    </Card>
  );
}

export function MemberPermissionsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Berechtigungen werden geladen">
      <DetailCardSkeleton title="Zugeordnete Richtlinien" description="Richtlinien und ihre Berechtigungen werden geladen." rows={3} />
      <DetailCardSkeleton title="Hauszugriff" description="Objektzugriffe werden geladen." rows={4} />
      <DetailCardSkeleton title="Modulrechte" description="Modulrechte werden geladen." rows={5} />
    </div>
  );
}

export function PolicyDetailsSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-busy="true" aria-label="Richtliniendetails werden geladen">
      <div className="flex flex-col gap-4 pb-6 border-b border-zinc-200 dark:border-zinc-800">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="flex flex-col gap-0.5 min-w-0">
            <Skeleton className="h-8 w-52" />
            <Skeleton className="h-4 w-40" />
          </div>
        </div>
      </div>
      <DetailCardSkeleton title="Name der Richtlinie" description="Der Richtlinienname wird geladen." rows={1} />
      <DetailCardSkeleton title="Objekt-Scope (Häuser-Zugriff)" description="Objektzugriffe werden geladen." rows={4} />
      <DetailCardSkeleton title="Modul- und Aktionsrechte" description="Modul- und Aktionsrechte werden geladen." contentClassName="p-0 sm:px-6 sm:pb-6" rows={5} />
    </div>
  );
}

export function AuditLogDetailSkeleton() {
  return (
    <div className="space-y-8 sm:space-y-10" aria-busy="true" aria-label="Audit-Log-Details werden geladen">
      <div className="space-y-5 border-t border-border/40 pt-4">
        <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground/50">Ereignis</p>
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="grid gap-2 sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4">
            <Skeleton className="h-4 w-24" />
            <Skeleton className={index === 1 ? "h-6 w-20 rounded-full" : "h-4 w-44"} />
          </div>
        ))}
      </div>
      <div className="space-y-5 border-t border-border/40 pt-4">
        <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground/50">Änderungen</p>
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="grid gap-2 sm:grid-cols-[140px_1fr] sm:items-center sm:gap-4">
            <Skeleton className="h-4 w-28" />
            <div className="flex items-center gap-2"><Skeleton className="h-4 w-24" /><Skeleton className="h-3 w-3" /><Skeleton className="h-4 w-32" /></div>
          </div>
        ))}
      </div>
    </div>
  );
}
