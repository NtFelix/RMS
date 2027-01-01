/** Pfad der Haus-Übersicht und einer Wohnung im Haus. */
export const hausPfad = (hausId: string) => `/haeuser/${hausId}`;
export const wohnungPfad = (hausId: string, wohnungId: string) => `/haeuser/${hausId}/wohnungen/${wohnungId}`;
export const vertragPfad = (hausId: string, wohnungId: string, vertragId: string) => `${wohnungPfad(hausId, wohnungId)}/vertrag/${vertragId}`;
export const kautionPfad = (hausId: string, kautionId: string) => `${hausPfad(hausId)}/kautionen/${kautionId}`;

/** Wohnung aus dem Pfad /haeuser/[id]/wohnungen/[wohnungId]; auf der Hausseite null. */
export function wohnungAusPfad(pathname: string | null): string | null {
  const teile = (pathname ?? "").split("/");
  return teile[3] === "wohnungen" ? (teile[4] ?? null) : null;
}
