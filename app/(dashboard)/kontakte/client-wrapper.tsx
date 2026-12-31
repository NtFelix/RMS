"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  SecondaryRail,
  RailSection,
  RailNavItem,
  PageTopBar,
  ToolbarFilterMenu,
  ToolbarSortMenu,
  ToolbarSearch,
  ToolbarPrimaryButton,
} from "@/components/dashboard/shell";
import { KontakteTable } from "@/components/kontakte/kontakte-table";
import {
  KONTAKT_SORT_OPTIONS,
  sortiereKontakte,
  type KontaktSortDirection,
  type KontaktSortKey,
} from "@/components/kontakte/kontakte-table-sort";
import type { KontaktDialogZustand } from "@/components/kontakte/kontakt-dialogs";
import { LazyOnFirstOpen, usePreloadWhenIdle } from "@/components/common/lazy-on-first-open";
import { KontakteSkeleton } from "./skeleton";
import { useKontakteFlagStatus } from "@/hooks/use-kontakte-flag";
import { useHydrated } from "@/hooks/use-hydrated";
import { ROUTES } from "@/lib/constants";
import type { KontaktZeile } from "@/app/kontakte-actions";

// Anlegen/Bearbeiten und Löschen sind eigene Fenster: sie laden, sobald der Browser nach dem ersten Paint ruhig ist
// (der erste Klick wartet dann nicht aufs Netz), aber nicht mit dem Seiten-Chunk.
const loadKontaktDialogs = () => import("@/components/kontakte/kontakt-dialogs");
const KontaktDialogs = dynamic(loadKontaktDialogs, { ssr: false });
const PRELOADED_WINDOWS = [loadKontaktDialogs] as const;
const NO_WINDOWS: readonly (() => Promise<unknown>)[] = [];

interface KontakteClientViewProps {
  initialKontakte: KontaktZeile[];
  ladeFehler: string | null;
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

type RollenFilter = "alle" | "mieter" | "bewerber" | "keine";

const ROLLEN_FILTER: { value: RollenFilter; label: string }[] = [
  { value: "alle", label: "Alle Personen" },
  { value: "mieter", label: "Mieter" },
  { value: "bewerber", label: "Bewerber" },
  { value: "keine", label: "Ohne Rolle" },
];

const passtZuRolle: Record<Exclude<RollenFilter, "alle">, (kontakt: KontaktZeile) => boolean> = {
  mieter: (kontakt) => kontakt.istMieter,
  bewerber: (kontakt) => kontakt.istBewerber,
  keine: (kontakt) => !kontakt.istMieter && !kontakt.istBewerber,
};

const FEHLER_KLASSE = "rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300";

export default function KontakteClientView({
  initialKontakte,
  ladeFehler,
  canCreate,
  canEdit,
  canDelete,
}: KontakteClientViewProps) {
  // Ohne Rechte zum Anlegen, Bearbeiten und Löschen öffnet sich nie ein Fenster: nichts vorladen
  usePreloadWhenIdle(canCreate || canEdit || canDelete ? PRELOADED_WINDOWS : NO_WINDOWS);
  // Das Flag kennt nur der Browser (PostHog-Cache): bis zur Hydration wie auf dem Server behandeln (Skeleton), sonst
  // passt das erste Client-Render nicht zum Server-HTML
  const hydrated = useHydrated();
  const flagRoh = useKontakteFlagStatus();
  const flagStatus = hydrated ? flagRoh : undefined;

  const [suche, setSuche] = useState("");
  const [rolle, setRolle] = useState<RollenFilter>("alle");
  const [sortKey, setSortKey] = useState<KontaktSortKey>("name");
  const [sortDirection, setSortDirection] = useState<KontaktSortDirection>("asc");
  const [dialog, setDialog] = useState<KontaktDialogZustand>(null);
  const [zumLoeschen, setZumLoeschen] = useState<KontaktZeile | null>(null);

  // Zähler der Rollen-Einträge: dasselbe Prädikat wie beim Filtern
  const rollenZaehler = useMemo(() => ({
    alle: initialKontakte.length,
    mieter: initialKontakte.filter(passtZuRolle.mieter).length,
    bewerber: initialKontakte.filter(passtZuRolle.bewerber).length,
    keine: initialKontakte.filter(passtZuRolle.keine).length,
  }), [initialKontakte]);

  const gefiltert = useMemo(() => {
    const q = suche.trim().toLowerCase();
    const nachRolle = rolle === "alle" ? initialKontakte : initialKontakte.filter(passtZuRolle[rolle]);
    const nachSuche = !q
      ? nachRolle
      : nachRolle.filter((kontakt) =>
          [kontakt.anzeigename, kontakt.email, kontakt.telefon, kontakt.ort]
            .some((wert) => (wert ?? "").toLowerCase().includes(q))
        );
    return sortiereKontakte(nachSuche, sortKey, sortDirection);
  }, [initialKontakte, suche, rolle, sortKey, sortDirection]);

  // Vor dem Laden des Flags das Seiten-Skeleton zeigen, damit kein Hinweis kurz aufblitzt und nichts springt.
  if (flagStatus === undefined) {
    return <KontakteSkeleton mitAktionen={canEdit || canDelete} />;
  }
  if (flagStatus === false) {
    return (
      <div className="flex min-h-full flex-col">
        <PageTopBar breadcrumbs={[{ label: "Verwaltung" }, { label: "Kontakte" }]} />
        <div className="flex flex-col gap-3 p-4 sm:p-6">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Dieser Bereich ist für Ihr Konto noch nicht verfügbar.
          </p>
          <div>
            <Button asChild variant="outline">
              <Link href={ROUTES.HOME}>Zurück zum Dashboard</Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const oeffneNeu = () => setDialog({ modus: "neu" });
  const oeffneBearbeiten = (zeile: KontaktZeile) => setDialog({ modus: "bearbeiten", zeile });

  return (
    <div className="flex min-h-full flex-col">
      <SecondaryRail title="Kontakte">
        <RailSection label="Rollen">
          {ROLLEN_FILTER.map(({ value, label }) => (
            <RailNavItem
              key={value}
              data-testid={`filter-${value}`}
              label={label}
              active={rolle === value}
              count={rollenZaehler[value]}
              onClick={() => setRolle(value)}
            />
          ))}
        </RailSection>
      </SecondaryRail>

      <PageTopBar
        breadcrumbs={[{ label: "Verwaltung" }, { label: "Kontakte" }]}
        tools={
          <>
            <ToolbarFilterMenu
              groups={[
                {
                  id: "rolle",
                  label: "Rolle",
                  options: ROLLEN_FILTER.filter((option) => option.value !== "alle").map((option) => ({
                    ...option,
                    count: rollenZaehler[option.value],
                  })),
                  selected: rolle === "alle" ? [] : [rolle],
                  onChange: (selected) => setRolle((selected[0] as RollenFilter | undefined) ?? "alle"),
                },
              ]}
              onReset={() => setRolle("alle")}
            />
            <ToolbarSortMenu
              options={KONTAKT_SORT_OPTIONS}
              sortKey={sortKey}
              direction={sortDirection}
              onChange={(key, direction) => {
                setSortKey(key as KontaktSortKey);
                setSortDirection(direction);
              }}
            />
            <ToolbarSearch
              data-testid="search-input"
              placeholder="Name, E-Mail, Telefon oder Ort suchen"
              value={suche}
              onChange={setSuche}
            />
          </>
        }
        actions={
          canCreate ? (
            <ToolbarPrimaryButton id="create-kontakt-btn" icon={Plus} onClick={oeffneNeu}>
              Person anlegen
            </ToolbarPrimaryButton>
          ) : undefined
        }
      />

      <div className="flex flex-col gap-4 p-4 sm:p-6">
        {ladeFehler && <div role="alert" className={FEHLER_KLASSE}>{ladeFehler}</div>}

        <KontakteTable
          kontakte={gefiltert}
          hatPersonen={initialKontakte.length > 0}
          sortKey={sortKey}
          sortDirection={sortDirection}
          onSortChange={(key, direction) => {
            setSortKey(key);
            setSortDirection(direction);
          }}
          canEdit={canEdit}
          canDelete={canDelete}
          onEdit={oeffneBearbeiten}
          onDelete={setZumLoeschen}
        />
      </div>

      <LazyOnFirstOpen open={dialog !== null || zumLoeschen !== null}>
        <KontaktDialogs
          dialog={dialog}
          onDialogClose={() => setDialog(null)}
          zumLoeschen={zumLoeschen}
          onLoeschenClose={() => setZumLoeschen(null)}
        />
      </LazyOnFirstOpen>
    </div>
  );
}
