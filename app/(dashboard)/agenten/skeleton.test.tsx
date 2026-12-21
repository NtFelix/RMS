import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AgentErgebnisseSkeleton, AgentenSkeleton } from './skeleton';
import { AgentCard } from '@/components/agent-builder/AgentCard';
import {
  AGENT_CARD_PLACEHOLDER_CLASS,
  AGENT_RAIL_LIST_CLASS,
} from '@/components/agent-builder/agent-layout-classes';

function parse(html: string) {
  const root = document.createElement('div');
  root.innerHTML = html;
  return root;
}

function railSection(root: HTMLElement, label: string) {
  const section = Array.from(root.querySelectorAll('section')).find(
    (s) => s.querySelector('h3')?.textContent === label,
  );
  if (!section) throw new Error(`Rail-Abschnitt "${label}" fehlt`);
  return section;
}

describe('Skeleton der Ergebnis-Ansicht: Rail', () => {
  // Die Zahl der Agenten ist vorab unbekannt, "Status" liegt darunter: Der Abschnitt "Agent" hat deshalb eine feste
  // Mindesthöhe von vier Zeilen (Alle + drei) und bleibt beim Eintreffen der Liste gleich hoch.
  it('stellt den Abschnitt "Agent" als Listenbox mit vier Zeilen dar, "Status" liegt außerhalb', () => {
    const root = parse(renderToStaticMarkup(<AgentErgebnisseSkeleton />));
    const agent = railSection(root, 'Agent');

    const list = agent.querySelector(':scope > div:last-child');
    expect(list?.className).toBe(AGENT_RAIL_LIST_CLASS);
    expect(list?.children).toHaveLength(4);
    Array.from(list!.children).forEach((row) => expect(row.className).toContain('h-8'));

    const status = railSection(root, 'Status');
    // "Status" ist eine einfache Zeilenliste ohne Listenbox: Label + sechs Zeilen direkt im Abschnitt
    expect(status.children).toHaveLength(7);
    expect(status.querySelector('.overflow-y-auto')).toBeNull();
  });

  it('die Listenbox hat Boden (vier Zeilen) und Decke, aber keine feste Höhe', () => {
    expect(AGENT_RAIL_LIST_CLASS).toContain('min-h-[9.25rem]');
    expect(AGENT_RAIL_LIST_CLASS).toMatch(/max-h-\[/);
    expect(AGENT_RAIL_LIST_CLASS).toContain('overflow-y-auto');
    // 4 Zeilen à 32 px + 3 Abstände à 4 px + 2 x 4 px Padding (durch negativen Rand ausgeglichen) = 148 px
    expect(4 * 32 + 3 * 4 + 2 * 4).toBe(9.25 * 16);
  });
});

describe('Kartenplatzhalter der Übersicht', () => {
  it('nutzt im Skeleton die gemeinsame Platzhalter-Klasse mit fester Höhe', () => {
    const root = parse(renderToStaticMarkup(<AgentenSkeleton />));
    const placeholders = Array.from(root.querySelectorAll('div')).filter(
      (el) => el.className === AGENT_CARD_PLACEHOLDER_CLASS,
    );

    expect(placeholders).toHaveLength(3);
    // Gemessene Höhe der echten Karte mit einer Beschreibungszeile: 218,5 px (ohne Beschreibung 185, zwei Zeilen 238)
    expect(AGENT_CARD_PLACEHOLDER_CLASS).toContain('h-[220px]');
  });

  // Die Karte hat keine feste Höhe. Der Platzhalter stimmt nur, solange der Aufbau gleich bleibt: Ändert sich einer
  // dieser Anker, die Karte neu messen und AGENT_CARD_PLACEHOLDER_CLASS anpassen.
  it('die echte Karte hat den Aufbau, auf dem die Platzhalterhöhe beruht', () => {
    const root = parse(
      renderToStaticMarkup(
        <AgentCard
          agent={{ id: 'a', name: 'Agent', status: 'aktiv', beschreibung: 'Text' }}
          onEdit={() => {}}
          onDelete={() => {}}
          onRun={() => {}}
        />,
      ),
    );
    const html = root.innerHTML;

    expect(html).toContain('p-6'); // CardHeader: 24 px oben, 24 px seitlich
    expect(root.querySelector('.pb-3.p-6, .p-6.pb-3')).not.toBeNull(); // Header-Abstand unten 12 px
    expect(html).toContain('w-10 h-10'); // Icon-Box 40 px
    expect(html).toContain('line-clamp-2'); // Beschreibung höchstens zwei Zeilen (19,5 px je Zeile)
    expect(html).toContain('leading-relaxed');
    expect(html).toContain('pt-2 border-t'); // Footer: 8 px + 1 px Linie
    expect(html).toContain('h-9'); // Button "Ausführen"
    expect(html).toContain('w-8 h-8'); // Icon-Buttons
  });
});
