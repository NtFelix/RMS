import type { ReactElement, ReactNode } from 'react';
import { render, type RenderResult } from '@testing-library/react';
import { ObjekteRahmenProvider } from '@/components/objekte/objekte-rahmen';
import { ObjekteRail } from '@/components/objekte/objekte-rail';
import { ObjekteTopBar } from '@/components/objekte/objekte-top-bar';
import { LEERE_OBJEKTE_UEBERSICHT, type ObjekteUebersicht } from '@/lib/server/objekte-uebersicht';

/** Synchrone Kennzahlen für den Rahmen; der Provider nimmt einen fertigen Wert (kein Suspense nötig). */
export function createObjekteUebersicht(overrides: Partial<ObjekteUebersicht> = {}): ObjekteUebersicht {
  return { ...LEERE_OBJEKTE_UEBERSICHT, verfuegbar: true, ...overrides };
}

/** Der Rahmen des Route-Group-Layouts (objekte): Rail, feste Top-Bar und die Seite darin. */
export function ObjekteRahmenFrame({
  daten = createObjekteUebersicht(),
  children,
}: {
  daten?: ObjekteUebersicht;
  children: ReactNode;
}) {
  return (
    <ObjekteRahmenProvider daten={daten}>
      <ObjekteRail />
      <ObjekteTopBar />
      {children}
    </ObjekteRahmenProvider>
  );
}

/**
 * Lässt usePathname den Pfad der Liste liefern ("/haeuser" oder "/wohnungen"), die die Rail für ihre Filter und
 * Ansichtsschalter braucht. Der globale Mock aus jest.setup.js liefert "/". Aufräumen: jest.restoreAllMocks() bzw.
 * das zurückgegebene Spy per mockRestore().
 */
export function mockPathname(pathname: string) {
  // require statt import * (der Namespace-Import wäre eine Kopie, auf der der Spy nicht greift)
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const navigation = require('next/navigation') as typeof import('next/navigation');
  return jest.spyOn(navigation, 'usePathname').mockReturnValue(pathname);
}

/** Rendert eine Seite im echten Rahmen (Rail + Top-Bar), wie das Layout (objekte) es tut. */
export function renderInObjekteRahmen(
  page: ReactElement,
  { daten, pathname }: { daten?: ObjekteUebersicht; pathname: string },
): RenderResult {
  mockPathname(pathname);
  return render(<ObjekteRahmenFrame daten={daten}>{page}</ObjekteRahmenFrame>);
}
