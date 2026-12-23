'use client';

import React, { useState, useEffect, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { Bot, ListChecks, Plus } from 'lucide-react';
import { AgentList } from '@/components/agent-builder/AgentList';
import { AgentItem } from '@/components/agent-builder/AgentCard';
import {
  SecondaryRail,
  RailSection,
  RailNavItem,
  PageTopBar,
  ToolbarFilterMenu,
  ToolbarSearch,
  ToolbarPrimaryButton,
} from '@/components/dashboard/shell';
import { useToast } from '@/hooks/use-toast';

// The 7-step wizard (seven step components and their form state) is only needed after "Neuer Agent" / edit, so it is
// not part of the overview's bundle. The placeholder keeps the area open while the chunk loads.
const AgentBuilder = dynamic(() => import('@/components/agent-builder/AgentBuilder').then((m) => m.AgentBuilder), {
  loading: () => (
    <div role="status" aria-busy="true" aria-label="Agent-Assistent wird geladen" className="h-96 animate-pulse rounded-lg border bg-muted/20" />
  ),
});

type StatusFilter = 'all' | AgentItem['status'];

const STATUS_OPTIONS: { value: AgentItem['status']; label: string }[] = [
  { value: 'aktiv', label: 'Aktiv' },
  { value: 'pausiert', label: 'Pausiert' },
  { value: 'entwurf', label: 'Entwurf' },
];

export function AgentsPageClient() {
  const { toast } = useToast();
  const [mode, setMode] = useState<'list' | 'builder'>('list');
  const [editingAgentId, setEditingAgentId] = useState<string | null>(null);
  const [agents, setAgents] = useState<AgentItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const fetchAgents = async (signal?: AbortSignal) => {
    try {
      setIsLoading(true);
      const res = await fetch('/api/agents', { signal });
      if (res.ok) {
        const data = await res.json();
        setAgents(Array.isArray(data) ? data : []);
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name !== 'AbortError') {
        console.error('Failed to fetch agents:', err);
      }
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    fetchAgents(controller.signal);
    return () => {
      controller.abort();
    };
  }, []);

  const handleCreateNew = () => {
    setEditingAgentId(null);
    setMode('builder');
  };

  const handleEdit = (agent: AgentItem) => {
    setEditingAgentId(agent.id);
    setMode('builder');
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Möchtest du diesen Agenten wirklich löschen?')) return;

    try {
      const res = await fetch(`/api/agents/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Fehler beim Löschen');
      }
      toast({
        title: 'Agent gelöscht',
        description: 'Der Agent wurde pausiert und in den Papierkorb verschoben.',
      });
      fetchAgents();
    } catch (err: unknown) {
      toast({
        title: 'Fehler',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    }
  };

  const handleRun = async (id: string) => {
    try {
      const res = await fetch(`/api/agents/${id}/run`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ trigger: 'manual' }),
      });

      if (!res.ok) {
        let errorMsg = 'Fehler beim Starten des Agenten';
        try {
          const errData = await res.json();
          errorMsg = errData.error || errorMsg;
        } catch {
          errorMsg = `Fehler (${res.status})`;
        }
        throw new Error(errorMsg);
      }

      const data = await res.json();
      toast({
        title: 'Agent gestartet',
        description: `Run-ID: ${data.runId}. Du kannst den Status in der Results View verfolgen.`,
      });
    } catch (err: unknown) {
      toast({
        title: 'Fehler beim Ausführen',
        description: err instanceof Error ? err.message : String(err),
        variant: 'destructive',
      });
    }
  };

  const statusCounts = useMemo(
    () => ({
      aktiv: agents.filter((a) => a.status === 'aktiv').length,
      pausiert: agents.filter((a) => a.status === 'pausiert').length,
      entwurf: agents.filter((a) => a.status === 'entwurf').length,
    }),
    [agents],
  );

  const filteredAgents = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return agents.filter(
      (agent) =>
        (statusFilter === 'all' || agent.status === statusFilter) &&
        (!term ||
          agent.name.toLowerCase().includes(term) ||
          (agent.beschreibung?.toLowerCase().includes(term) ?? false)),
    );
  }, [agents, searchTerm, statusFilter]);

  // Counts only once the list is loaded, so the rail does not show a misleading 0 first
  const countFor = (value: StatusFilter) => {
    if (isLoading) return undefined;
    return value === 'all' ? agents.length : statusCounts[value];
  };

  const isBuilder = mode === 'builder';

  return (
    <div className="flex min-h-full flex-col">
      <SecondaryRail title="KI-Agenten">
        <RailSection label="Ansichten">
          <RailNavItem
            icon={Bot}
            label="Agenten"
            active
            count={countFor('all')}
            onClick={() => setMode('list')}
          />
          <RailNavItem icon={ListChecks} label="Ergebnisse" href="/agenten/results" />
        </RailSection>

        {!isBuilder && (
          <RailSection label="Status">
            <RailNavItem
              data-testid="filter-all"
              label="Alle"
              active={statusFilter === 'all'}
              count={countFor('all')}
              onClick={() => setStatusFilter('all')}
            />
            {STATUS_OPTIONS.map(({ value, label }) => (
              <RailNavItem
                key={value}
                data-testid={`filter-${value}`}
                label={label}
                active={statusFilter === value}
                count={countFor(value)}
                onClick={() => setStatusFilter(value)}
              />
            ))}
          </RailSection>
        )}
      </SecondaryRail>

      {isBuilder ? (
        <>
          <PageTopBar
            breadcrumbs={[
              { label: 'KI-Agenten' },
              { label: 'Agenten' },
              { label: editingAgentId ? 'Agent bearbeiten' : 'Neuer Agent' },
            ]}
          />
          <div className="p-4 sm:p-6">
            <AgentBuilder
              agentId={editingAgentId}
              onClose={() => setMode('list')}
              onSuccess={() => {
                setMode('list');
                fetchAgents();
              }}
            />
          </div>
        </>
      ) : (
        <>
          <PageTopBar
            breadcrumbs={[{ label: 'KI-Agenten' }, { label: 'Agenten' }]}
            tools={
              <>
                <ToolbarFilterMenu
                  groups={[
                    {
                      id: 'status',
                      label: 'Status',
                      options: STATUS_OPTIONS.map((o) => ({ ...o, count: countFor(o.value) })),
                      selected: statusFilter === 'all' ? [] : [statusFilter],
                      onChange: (selected) =>
                        setStatusFilter(STATUS_OPTIONS.find((o) => o.value === selected[0])?.value ?? 'all'),
                    },
                  ]}
                  onReset={() => setStatusFilter('all')}
                />
                <ToolbarSearch
                  data-testid="search-input"
                  placeholder="Agenten suchen…"
                  value={searchTerm}
                  onChange={setSearchTerm}
                />
              </>
            }
            actions={
              <ToolbarPrimaryButton id="create-agent-btn" icon={Plus} onClick={handleCreateNew}>
                Neuer Agent
              </ToolbarPrimaryButton>
            }
          />
          <div className="p-4 sm:p-6">
            <AgentList
              agents={filteredAgents}
              onCreateNew={handleCreateNew}
              onEdit={handleEdit}
              onDelete={handleDelete}
              onRun={handleRun}
              isLoading={isLoading}
              isFiltered={searchTerm.trim() !== '' || statusFilter !== 'all'}
            />
          </div>
        </>
      )}
    </div>
  );
}
