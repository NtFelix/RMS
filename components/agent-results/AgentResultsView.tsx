'use client';

import React, { useState, useEffect } from 'react';
import { Bot, ListChecks } from 'lucide-react';
import { AgentRunList, RunSummary } from './AgentRunList';
import { AgentRunDetail, RunDetails } from './AgentRunDetail';
import type { AgentItem } from '@/components/agent-builder/AgentCard';
import { AGENT_RAIL_LIST_CLASS, AGENT_RESULTS_GRID_CLASS } from '@/components/agent-builder/agent-layout-classes';
import {
  SecondaryRail,
  RailSection,
  RailNavItem,
  PageTopBar,
  ToolbarFilterMenu,
} from '@/components/dashboard/shell';

const STATUS_OPTIONS = [
  { value: 'abgeschlossen', label: 'Abgeschlossen' },
  { value: 'laufend', label: 'Laufend' },
  { value: 'in_warteschlange', label: 'Warteschlange' },
  { value: 'fehler', label: 'Fehler' },
  { value: 'zeitueberschreitung', label: 'Timeouts' },
];

interface AgentResultsViewProps {
  initialAgentId?: string | null;
}

export function AgentResultsView({ initialAgentId }: AgentResultsViewProps) {
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [agents, setAgents] = useState<AgentItem[]>([]);
  const [selectedAgentId, setSelectedAgentId] = useState<string | null>(initialAgentId || null);
  const [statusFilter, setStatusFilter] = useState<string | null>(null);
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [selectedRunDetails, setSelectedRunDetails] = useState<RunDetails | null>(null);
  // Starts true: the list is fetched right after mount, so the first render (also the server HTML) shows the loading
  // placeholders instead of flashing "Keine Agent-Ausführungen gefunden" first.
  const [isLoadingRuns, setIsLoadingRuns] = useState(true);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);

  // Fetch agent list for filter dropdown
  useEffect(() => {
    let active = true;
    async function loadAgents() {
      try {
        const res = await fetch('/api/agents');
        if (res.ok && active) {
          const data = await res.json();
          setAgents(Array.isArray(data) ? data : []);
        }
      } catch (err) {
        if (active) console.error('Failed to fetch agents:', err);
      }
    }
    loadAgents();
    return () => {
      active = false;
    };
  }, []);

  // Fetch runs when agent or status filter changes
  useEffect(() => {
    let active = true;
    async function fetchRuns() {
      try {
        if (active) setIsLoadingRuns(true);
        const params = new URLSearchParams();
        if (selectedAgentId) params.set('agent_id', selectedAgentId);
        if (statusFilter) params.set('status', statusFilter);

        const res = await fetch(`/api/agents/runs?${params.toString()}`);
        if (res.ok && active) {
          const data = await res.json();
          const runArray = Array.isArray(data) ? data : [];
          setRuns(runArray);
          if (runArray.length > 0 && !selectedRunId) {
            setSelectedRunId(runArray[0].id);
            // Same commit as the selection: the detail area goes from loading to the details without showing
            // "Keine Ausführung ausgewählt" in between (the details effect only runs after this render).
            setIsLoadingDetails(true);
          }
        }
      } catch (err) {
        if (active) console.error('Failed to fetch runs:', err);
      } finally {
        if (active) setIsLoadingRuns(false);
      }
    }
    fetchRuns();
    return () => {
      active = false;
    };
  }, [selectedAgentId, statusFilter]);

  // Fetch run details when selectedRunId changes
  useEffect(() => {
    if (!selectedRunId) {
      setSelectedRunDetails(null);
      return;
    }

    let active = true;
    async function fetchRunDetails() {
      try {
        if (active) setIsLoadingDetails(true);
        const res = await fetch(`/api/agents/runs/${selectedRunId}`);
        if (res.ok && active) {
          const data = await res.json();
          setSelectedRunDetails(data);
        }
      } catch (err) {
        if (active) console.error('Failed to fetch run details:', err);
      } finally {
        if (active) setIsLoadingDetails(false);
      }
    }
    fetchRunDetails();
    return () => {
      active = false;
    };
  }, [selectedRunId]);

  const agentLabel = (agent: AgentItem) => `${agent.icon || '🤖'} ${agent.name}`;

  return (
    <div className="flex min-h-full flex-col">
      <SecondaryRail title="KI-Agenten">
        <RailSection label="Ansichten">
          <RailNavItem icon={Bot} label="Agenten" href="/agenten" />
          <RailNavItem icon={ListChecks} label="Ergebnisse" active />
        </RailSection>

        <RailSection label="Agent">
          {/* Fixed floor and ceiling, so the "Status" section does not move when the agent list arrives */}
          <div className={AGENT_RAIL_LIST_CLASS}>
            <RailNavItem
              label="Alle Agenten"
              active={selectedAgentId === null}
              onClick={() => setSelectedAgentId(null)}
            />
            {agents.map((agent) => (
              <RailNavItem
                key={agent.id}
                label={agentLabel(agent)}
                active={selectedAgentId === agent.id}
                onClick={() => setSelectedAgentId(agent.id)}
              />
            ))}
          </div>
        </RailSection>

        <RailSection label="Status">
          <RailNavItem
            label="Alle Status"
            active={statusFilter === null}
            onClick={() => setStatusFilter(null)}
          />
          {STATUS_OPTIONS.map(({ value, label }) => (
            <RailNavItem
              key={value}
              label={label}
              active={statusFilter === value}
              onClick={() => setStatusFilter(value)}
            />
          ))}
        </RailSection>
      </SecondaryRail>

      <PageTopBar
        breadcrumbs={[{ label: 'KI-Agenten', href: '/agenten' }, { label: 'Ergebnisse' }]}
        tools={
          <ToolbarFilterMenu
            groups={[
              ...(agents.length > 0
                ? [
                    {
                      id: 'agent',
                      label: 'Agent',
                      options: agents.map((agent) => ({ value: agent.id, label: agentLabel(agent) })),
                      selected: selectedAgentId ? [selectedAgentId] : [],
                      onChange: (selected: string[]) => setSelectedAgentId(selected[0] ?? null),
                    },
                  ]
                : []),
              {
                id: 'status',
                label: 'Status',
                options: STATUS_OPTIONS,
                selected: statusFilter ? [statusFilter] : [],
                onChange: (selected: string[]) => setStatusFilter(selected[0] ?? null),
              },
            ]}
            onReset={() => {
              setSelectedAgentId(null);
              setStatusFilter(null);
            }}
          />
        }
      />

      <div className={`${AGENT_RESULTS_GRID_CLASS} p-4 sm:p-6`}>
        <div className="max-md:min-w-0 xl:col-span-4">
          <AgentRunList
            runs={runs}
            selectedRunId={selectedRunId}
            onSelectRun={setSelectedRunId}
            isLoading={isLoadingRuns}
          />
        </div>

        <div className="max-md:min-w-0 xl:col-span-8">
          <AgentRunDetail
            runDetails={selectedRunDetails}
            isLoading={isLoadingDetails || (isLoadingRuns && selectedRunDetails === null)}
          />
        </div>
      </div>
    </div>
  );
}
