// Sortierung der Aufgabenliste (eigene Datei, damit die Komponenten-Dateien nur Komponenten exportieren)
export type TaskSortKey = 'faelligkeit' | 'name' | 'erstellt';

export const SORT_OPTIONS: { value: TaskSortKey; label: string }[] = [
  { value: 'faelligkeit', label: 'Fälligkeit' },
  { value: 'name', label: 'Name' },
  { value: 'erstellt', label: 'Erstellt' },
];
