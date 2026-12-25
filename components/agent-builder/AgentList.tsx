'use client';

import React from 'react';
import { AgentCard, AgentItem } from './AgentCard';
import { Button } from '@/components/ui/button';
import { Plus, Bot } from 'lucide-react';
import { AGENT_CARD_PLACEHOLDER_CLASS, AGENT_GRID_CLASS } from './agent-layout-classes';

interface AgentListProps {
  /** Already filtered by search and status (the controls live in the page's top bar and rail). */
  agents: AgentItem[];
  onCreateNew: () => void;
  onEdit: (agent: AgentItem) => void;
  onDelete: (id: string) => void;
  onRun: (id: string) => void;
  isLoading?: boolean;
  /** A search term or status filter is active: changes the empty state. */
  isFiltered?: boolean;
}

export function AgentList({
  agents = [],
  onCreateNew,
  onEdit,
  onDelete,
  onRun,
  isLoading,
  isFiltered,
}: AgentListProps) {
  if (isLoading) {
    return (
      <div className={AGENT_GRID_CLASS}>
        {[1, 2, 3].map((i) => (
          <div key={i} className={AGENT_CARD_PLACEHOLDER_CLASS} />
        ))}
      </div>
    );
  }

  if (agents.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 border rounded-lg border-dashed bg-muted/10 text-center max-md:px-4">
        <Bot className="w-12 h-12 text-muted-foreground mb-3" />
        <h3 className="text-base font-semibold text-foreground">Keine KI-Agenten gefunden</h3>
        <p className="text-xs text-muted-foreground max-w-sm mt-1 mb-4">
          {isFiltered
            ? 'Es wurde kein Agent für deine Suche oder deinen Filter gefunden.'
            : 'Erstelle deinen ersten benutzerdefinierten Agenten mit dem 7-Schritt-Wizard.'}
        </p>
        {!isFiltered && (
          <Button type="button" size="sm" onClick={onCreateNew} className="gap-2 text-xs max-md:h-10">
            <Plus className="w-4 h-4" /> Agenten Erstellen
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className={AGENT_GRID_CLASS}>
      {agents.map((agent) => (
        <AgentCard
          key={agent.id}
          agent={agent}
          onEdit={onEdit}
          onDelete={onDelete}
          onRun={onRun}
        />
      ))}
    </div>
  );
}
