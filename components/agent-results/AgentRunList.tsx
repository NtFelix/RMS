'use client';

import React from 'react';
import { AgentRunStatusBadge } from './AgentRunStatusBadge';

export interface RunSummary {
  id: string;
  agent_id?: string;
  status: string;
  ausfuehrungs_typ: string;
  auth_mode: string;
  gestartet_am?: string;
  beendet_am?: string;
  ergebnis?: any;
  fehler_meldung?: string;
  konversation_id?: string;
}

interface AgentRunListProps {
  runs: RunSummary[];
  selectedRunId?: string | null;
  onSelectRun: (id: string) => void;
  isLoading?: boolean;
}

const calculateDuration = (start?: string, end?: string) => {
  if (!start || !end) return '-';
  const durationMs = new Date(end).getTime() - new Date(start).getTime();
  if (durationMs < 1000) return `${durationMs}ms`;
  return `${(durationMs / 1000).toFixed(1)}s`;
};

const dateTimeFormatter = new Intl.DateTimeFormat('de-DE', {
  timeZone: 'Europe/Berlin',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

const formatDate = (dateStr?: string) => {
  if (!dateStr) return '-';
  const date = new Date(dateStr);
  return Number.isNaN(date.getTime()) ? '-' : dateTimeFormatter.format(date);
};

export function AgentRunList({
  runs = [],
  selectedRunId,
  onSelectRun,
  isLoading,
}: AgentRunListProps) {
  return (
    <div className="space-y-4">
      <h3 className="font-semibold text-sm text-foreground">Ausführungshistorie</h3>

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-16 border rounded-lg animate-pulse bg-muted/30" />
          ))}
        </div>
      ) : runs.length === 0 ? (
        <div className="p-8 border rounded-lg text-center text-xs text-muted-foreground bg-muted/10">
          Keine Agent-Ausführungen gefunden.
        </div>
      ) : (
        <div className="space-y-2 max-h-[650px] overflow-y-auto pr-1">
          {runs.map((run) => {
            const isSelected = run.id === selectedRunId;
            return (
              <button
                type="button"
                key={run.id}
                onClick={() => onSelectRun(run.id)}
                className={`w-full text-left p-3 border rounded-lg cursor-pointer transition-colors ${
                  isSelected ? 'bg-accent/60 border-primary ring-1 ring-primary' : 'bg-card hover:bg-muted/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <AgentRunStatusBadge status={run.status} />
                  <span className="text-[11px] font-mono text-muted-foreground">
                    {calculateDuration(run.gestartet_am, run.beendet_am)}
                  </span>
                </div>
                <div className="text-xs text-muted-foreground flex items-center justify-between">
                  <span className="truncate">Modus: {run.auth_mode}</span>
                  <span className="text-[11px]">{formatDate(run.gestartet_am)}</span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
