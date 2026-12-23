
"use client";

import { useState, useCallback, useMemo, useEffect, useRef, useEffectEvent } from "react";
import dynamic from "next/dynamic";
import { Plus, Mail as MailIcon, Send, Inbox, FileEdit, Star, Archive, RefreshCw } from "lucide-react";
import {
  SecondaryRail,
  RailSection,
  RailNavItem,
  RailStats,
  RailStat,
  PageTopBar,
  ToolbarIconButton,
  ToolbarSortMenu,
  ToolbarSearch,
  ToolbarPrimaryButton,
} from "@/components/dashboard/shell";
import { MailsTable } from "@/components/mails-table";
import { MailBulkActionBar } from "@/components/mail-bulk-action-bar";
import { usePreloadWhenIdle } from "@/components/common/lazy-on-first-open";
import { PAGINATION } from "@/constants";
import {
  getEmailSummary,
  updateEmailReadStatus,
  toggleEmailFavorite,
  moveEmailToFolder,
  deleteEmailPermanently,
  type EmailSummary
} from "@/lib/email-utils";
import { useRouter } from "next/navigation";
import { type LegacyMail, type Mail as DbMail, convertToLegacyMail } from "@/types/Mail";
import { useToast } from "@/hooks/use-toast";
import { buildCsvContent, downloadCsv } from "@/lib/csv-export";

// Detailansicht (DOMPurify, Anhänge, Größenänderung) erst laden, wenn eine Mail geöffnet wird; im Leerlauf nach dem
// ersten Rendern vorladen, damit der erste Klick nicht aufs Netz wartet
const loadMailDetailPanel = () => import("@/components/mail-detail-panel").then((mod) => mod.MailDetailPanel);
const MailDetailPanel = dynamic(loadMailDetailPanel, { ssr: false });

// Re-export for backward compatibility
export type Mail = LegacyMail;

interface MailsClientViewProps {
  initialMails: LegacyMail[];
  /** Gesamtzahl der Mails vom Server; ohne sie (Serverabfrage fehlgeschlagen) lädt die Seite die Liste im Browser nach. */
  initialTotal?: number | null;
  /** Kennzahlen vom Server; ohne sie holt die Seite sie im Browser. */
  initialSummary?: EmailSummary | null;
  userId: string;
}

const FOLDERS = [
  { id: "inbox", label: "Posteingang", icon: Inbox },
  { id: "drafts", label: "Entwürfe", icon: FileEdit },
  { id: "sent", label: "Gesendet", icon: Send },
  { id: "favorites", label: "Favoriten", icon: Star },
  { id: "archive", label: "Archiv", icon: Archive },
] as const;

const SORT_OPTIONS = [
  { value: "date", label: "Datum" },
  { value: "subject", label: "Betreff" },
  { value: "sender", label: "Absender" },
];

const EMPTY_SUMMARY: EmailSummary = {
  total: 0, unread: 0, inbox: 0, sent: 0, drafts: 0, archive: 0, trash: 0, spam: 0, favorites: 0
};

export default function MailsClientView({
  initialMails,
  initialTotal = null,
  initialSummary = null,
  userId,
}: MailsClientViewProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [activeTab, setActiveTab] = useState("inbox");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedMails, setSelectedMails] = useState<Set<string>>(new Set());
  const [selectedMail, setSelectedMail] = useState<LegacyMail | null>(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [mailData, setMailData] = useState<LegacyMail[]>(initialMails);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(initialTotal === null || initialMails.length < initialTotal);
  const [isLoading, setIsLoading] = useState(false);
  const [sortKey, setSortKey] = useState<string>('date');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');

  // Summary state from server (more accurate than client-side calculation)
  const [summary, setSummary] = useState<EmailSummary>(initialSummary ?? EMPTY_SUMMARY);

  usePreloadWhenIdle([loadMailDetailPanel]);

  // Kennzahlen im Browser holen (effizienter RPC), nur wenn der Server sie nicht mitgeliefert hat.
  // Bewusst nur einmal beim Mounten: spätere Server-Props ändern den lokalen State nicht (Aktualisierung über handleRefresh),
  // daher liest das Effect Event initialSummary, ohne den Effect davon abhängig zu machen.
  const loadSummaryIfMissing = useEffectEvent(async () => {
    if (initialSummary) return;
    try {
      const summaryData = await getEmailSummary();
      setSummary(summaryData);
    } catch (error) {
      console.error('Error fetching email summary:', error);
    }
  });

  useEffect(() => {
    loadSummaryIfMissing();
  }, []);

  const handleAddMail = useCallback(() => {
    // TODO: Implement mail creation logic
    console.log("Neue E-Mail hinzufügen");
  }, []);

  const handleMailClick = useCallback((mail: LegacyMail) => {
    setSelectedMail(mail);
  }, []);

  const handleClosePanel = useCallback(() => {
    setSelectedMail(null);
  }, []);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      // Refresh the page to get latest data
      router.refresh();
      // Refresh summary using efficient RPC
      const summaryData = await getEmailSummary();
      setSummary(summaryData);
    } catch (error) {
      console.error('Error refreshing emails:', error);
    } finally {
      setIsRefreshing(false);
    }
  }, [router]);

  const handleToggleRead = useCallback(async (mailId: string, isRead: boolean) => {
    try {
      await updateEmailReadStatus(mailId, isRead);
      toast({ title: isRead ? 'Als gelesen markiert' : 'Als ungelesen markiert' });
      router.refresh();
    } catch {
      toast({ title: 'Fehler beim Aktualisieren', variant: 'destructive' });
    }
  }, [router, toast]);

  const handleToggleFavorite = useCallback(async (mailId: string, isFavorite: boolean) => {
    try {
      await toggleEmailFavorite(mailId, isFavorite);
      toast({ title: isFavorite ? 'Als Favorit markiert' : 'Favorit entfernt' });
      router.refresh();
    } catch {
      toast({ title: 'Fehler beim Aktualisieren', variant: 'destructive' });
    }
  }, [router, toast]);

  const handleArchive = useCallback(async (mailId: string) => {
    try {
      await moveEmailToFolder(mailId, 'archive');
      toast({ title: 'E-Mail archiviert' });
      router.refresh();
    } catch {
      toast({ title: 'Fehler beim Archivieren', variant: 'destructive' });
    }
  }, [router, toast]);

  const handleDeletePermanently = useCallback(async (mailId: string) => {
    try {
      // Close the detail panel if this email is currently selected
      if (selectedMail?.id === mailId) {
        setSelectedMail(null);
      }

      await deleteEmailPermanently(mailId, userId);
      toast({ title: 'E-Mail endgültig gelöscht' });
      router.refresh();
    } catch (error) {
      console.error('Error deleting email:', {
        error,
        message: error instanceof Error ? error.message : 'Unknown error',
        mailId,
        userId
      });
      const errorMessage = error instanceof Error ? error.message : 'Fehler beim Löschen';
      toast({ title: errorMessage, variant: 'destructive' });
    }
  }, [router, userId, selectedMail, toast]);

  // Bulk action handlers
  const handleBulkExport = useCallback(() => {
    const selectedMailsData = mailData.filter(m => selectedMails.has(m.id));

    const headers = ['Datum', 'Betreff', 'Empfänger', 'Status', 'Typ', 'Quelle'];
    const rows = selectedMailsData.map(m => [
      m.date,
      m.subject,
      m.sender,
      m.status,
      m.type,
      m.source,
    ]);

    const csv = buildCsvContent(headers, rows);
    downloadCsv(csv, `emails_export_${new Date().toISOString().split('T')[0]}.csv`);

    toast({ title: `${selectedMails.size} E-Mails exportiert` });
  }, [selectedMails, mailData, toast]);

  const handleBulkMarkAsRead = useCallback(async () => {
    try {
      const promises = Array.from(selectedMails).map(id =>
        updateEmailReadStatus(id, true)
      );
      await Promise.all(promises);
      toast({ title: `${selectedMails.size} E-Mails als gelesen markiert` });
      router.refresh();
    } catch {
      toast({ title: 'Fehler beim Aktualisieren', variant: 'destructive' });
    }
  }, [selectedMails, router, toast]);

  const handleBulkMarkAsUnread = useCallback(async () => {
    try {
      const promises = Array.from(selectedMails).map(id =>
        updateEmailReadStatus(id, false)
      );
      await Promise.all(promises);
      toast({ title: `${selectedMails.size} E-Mails als ungelesen markiert` });
      router.refresh();
    } catch {
      toast({ title: 'Fehler beim Aktualisieren', variant: 'destructive' });
    }
  }, [selectedMails, router, toast]);

  const handleBulkToggleFavorite = useCallback(async () => {
    try {
      const promises = Array.from(selectedMails).map(id => {
        const mail = mailData.find(m => m.id === id);
        return toggleEmailFavorite(id, !mail?.favorite);
      });
      await Promise.all(promises);
      toast({ title: `${selectedMails.size} E-Mails aktualisiert` });
      router.refresh();
    } catch {
      toast({ title: 'Fehler beim Aktualisieren', variant: 'destructive' });
    }
  }, [selectedMails, mailData, router, toast]);

  const handleBulkArchive = useCallback(async () => {
    try {
      const promises = Array.from(selectedMails).map(id =>
        moveEmailToFolder(id, 'archive')
      );
      await Promise.all(promises);
      toast({ title: `${selectedMails.size} E-Mails archiviert` });
      setSelectedMails(new Set());
      router.refresh();
    } catch {
      toast({ title: 'Fehler beim Archivieren', variant: 'destructive' });
    }
  }, [selectedMails, router, toast]);

  const handleBulkDeletePermanently = useCallback(async () => {
    try {
      const promises = Array.from(selectedMails).map(id =>
        deleteEmailPermanently(id, userId)
      );
      await Promise.all(promises);
      toast({ title: `${selectedMails.size} E-Mails endgültig gelöscht` });
      setSelectedMails(new Set());
      router.refresh();
    } catch {
      toast({ title: 'Fehler beim Löschen', variant: 'destructive' });
    }
  }, [selectedMails, userId, router, toast]);

  const handleBulkMoveToFolder = useCallback(async (folder: string) => {
    try {
      const promises = Array.from(selectedMails).map(id =>
        moveEmailToFolder(id, folder)
      );
      await Promise.all(promises);
      toast({ title: `${selectedMails.size} E-Mails verschoben` });
      setSelectedMails(new Set());
      router.refresh();
    } catch {
      toast({ title: 'Fehler beim Verschieben', variant: 'destructive' });
    }
  }, [selectedMails, router, toast]);

  // Filter all mails based on tab and search
  const filteredMails = useMemo(() => {
    const mailsByTab = mailData.filter(mail => {
      switch (activeTab) {
        case 'inbox':
          return mail.type === 'inbox';
        case 'drafts':
          return mail.status === 'draft';
        case 'sent':
          return mail.status === 'sent';
        case 'favorites':
          return mail.favorite;
        case 'archive':
          return mail.status === 'archiv';
        default:
          return true;
      }
    });

    if (!searchQuery) {
      return mailsByTab;
    }

    return mailsByTab.filter(mail =>
      mail.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
      mail.sender.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [mailData, activeTab, searchQuery]);

  // Ordner- oder Suchwechsel blendet Mails aus: ausgeblendete verlassen die Auswahl, sonst würden Löschen,
  // Archivieren, Verschieben und Export Mails treffen, die der Nutzer nicht mehr sieht
  useEffect(() => {
    const visible = new Set(filteredMails.map((mail) => mail.id));
    setSelectedMails((prev) => {
      const kept = Array.from(prev).filter((id) => visible.has(id));
      return kept.length === prev.size ? prev : new Set(kept);
    });
  }, [filteredMails]);

  // Load more mails function - matches finance page pattern
  const loadMoreMails = useCallback(async (resetData = false) => {
    if (isLoading || (!hasMore && !resetData)) return;

    setIsLoading(true);

    const targetPage = resetData ? 1 : page + 1;

    try {
      const params = new URLSearchParams({
        page: targetPage.toString(),
        pageSize: PAGINATION.DEFAULT_PAGE_SIZE.toString(),
        sortKey: sortKey,
        sortDirection: sortDirection,
      });

      const response = await fetch(`/api/mails?${params.toString()}`);

      if (!response.ok) {
        throw new Error('Failed to fetch more emails');
      }

      const newMails = await response.json();
      const totalCount = parseInt(response.headers.get('X-Total-Count') || '0', 10);

      // Convert to legacy format using the centralized conversion function
      const convertedMails: LegacyMail[] = (newMails as DbMail[]).map(convertToLegacyMail);

      if (resetData) {
        // Replace all data when resetting (e.g., after sort change)
        setMailData(convertedMails);
        setPage(1);
      } else {
        // Append new mails, avoiding duplicates
        setMailData(prev => {
          const existingIds = new Set(prev.map((m: LegacyMail) => m.id));
          const uniqueNewMails = convertedMails.filter((m: LegacyMail) => !existingIds.has(m.id));
          return [...prev, ...uniqueNewMails];
        });
        setPage(targetPage);
      }

      // Check if there are more records to load
      const loadedCount = resetData ? convertedMails.length : mailData.length + convertedMails.length;
      setHasMore(loadedCount < totalCount);
    } catch (error) {
      console.error('Error loading more mails:', error);
      toast({ title: 'Fehler beim Laden weiterer E-Mails', variant: 'destructive' });
    } finally {
      setIsLoading(false);
    }
  }, [page, hasMore, isLoading, mailData.length, sortKey, sortDirection, toast]);

  // Reload data when sort changes. Die erste Seite kommt vom Server (gleiche Sortierung und Seitengröße), sie wird beim
  // Mounten nicht noch einmal geholt: sonst ersetzt die Antwort die Zeilen kurz nach dem Rendern.
  // Note: We intentionally exclude loadMoreMails from deps to avoid infinite loops
  // since loadMoreMails itself depends on mailData.length which it modifies
  const loadedSortRef = useRef({ sortKey, sortDirection });
  useEffect(() => {
    const sortChanged = loadedSortRef.current.sortKey !== sortKey || loadedSortRef.current.sortDirection !== sortDirection;
    loadedSortRef.current = { sortKey, sortDirection };
    if (!sortChanged && initialTotal !== null) return;
    loadMoreMails(true);
  }, [sortKey, sortDirection]);


  const activeFolder = FOLDERS.find((folder) => folder.id === activeTab) ?? FOLDERS[0];

  // Nur Ordner mit eindeutiger Server-Zahl: Posteingang und Gesendet weichen von der Listenlogik ab (siehe convertToLegacyMail),
  // und solange die Summary nicht geladen ist (total 0) bleibt der Zähler weg statt kurz "0" zu zeigen.
  const folderCounts: Partial<Record<(typeof FOLDERS)[number]["id"], number>> =
    summary.total > 0 ? { drafts: summary.drafts, favorites: summary.favorites, archive: summary.archive } : {};

  return (
    <div className="flex flex-col min-h-full">
      <SecondaryRail title="E-Mails">
        <RailSection label="Ordner">
          {FOLDERS.map((folder) => (
            <RailNavItem
              key={folder.id}
              icon={folder.icon}
              label={folder.label}
              active={activeTab === folder.id}
              count={folderCounts[folder.id]}
              onClick={() => setActiveTab(folder.id)}
            />
          ))}
        </RailSection>

        <RailSection label="Kennzahlen">
          <RailStats>
            <RailStat
              label="E-Mails gesamt"
              value={summary.total}
              icon={<MailIcon className="size-4 text-muted-foreground" />}
            />
            <RailStat
              label="Ungelesen"
              value={summary.unread}
              icon={<Inbox className="size-4 text-muted-foreground" />}
            />
            <RailStat
              label="Gesendet / Entwurf"
              value={`${summary.sent} / ${summary.drafts}`}
              icon={<Send className="size-4 text-muted-foreground" />}
            />
          </RailStats>
        </RailSection>
      </SecondaryRail>

      <PageTopBar
        breadcrumbs={[{ label: "Tools" }, { label: "E-Mails" }, { label: activeFolder.label }]}
        tools={
          <>
            <ToolbarIconButton
              icon={RefreshCw}
              label="Aktualisieren"
              onClick={handleRefresh}
              disabled={isRefreshing}
              className={isRefreshing ? "[&_svg]:animate-spin" : undefined}
            />
            <ToolbarSortMenu
              options={SORT_OPTIONS}
              sortKey={sortKey}
              direction={sortDirection}
              onChange={(key, direction) => {
                setSortKey(key);
                setSortDirection(direction);
              }}
            />
            <ToolbarSearch
              data-testid="search-input"
              placeholder="E-Mails suchen…"
              value={searchQuery}
              onChange={setSearchQuery}
            />
          </>
        }
        actions={
          <ToolbarPrimaryButton icon={Plus} onClick={handleAddMail}>
            Neue E-Mail
          </ToolbarPrimaryButton>
        }
      />

      <div className="flex flex-col gap-4 p-4 sm:p-6">
        <MailsTable
          mails={filteredMails}
          selectedMails={selectedMails}
          onSelectionChange={setSelectedMails}
          onMailClick={handleMailClick}
          onToggleRead={handleToggleRead}
          onToggleFavorite={handleToggleFavorite}
          onArchive={handleArchive}
          onDeletePermanently={handleDeletePermanently}
          hasMore={hasMore}
          isLoading={isLoading}
          loadMails={() => loadMoreMails(false)}
          sortKey={sortKey}
          sortDirection={sortDirection}
          onSortChange={(key, direction) => {
            setSortKey(key);
            setSortDirection(direction);
          }}
        />
      </div>

      <MailBulkActionBar
        selectedMails={selectedMails}
        mails={filteredMails}
        onClearSelection={() => setSelectedMails(new Set())}
        onExport={handleBulkExport}
        onMarkAsRead={handleBulkMarkAsRead}
        onMarkAsUnread={handleBulkMarkAsUnread}
        onToggleFavorite={handleBulkToggleFavorite}
        onArchive={handleBulkArchive}
        onDeletePermanently={handleBulkDeletePermanently}
        onMoveToFolder={handleBulkMoveToFolder}
      />

      {selectedMail && (
        <MailDetailPanel
          mail={selectedMail}
          onClose={handleClosePanel}
          userId={userId}
        />
      )}
    </div>
  );
}
