"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useOnboardingStore } from "@/hooks/use-onboarding-store";
import { findVisible, waitUntil } from "./tour-dom";
import "./onboarding.css";

const ATTRIBUTE = "data-tour-active";

/** Opens the page of the current tour station and outlines its element. The page stays usable all the time. */
export function useTourStation() {
  const router = useRouter();
  const pathname = usePathname();
  const station = useOnboardingStore((s) => (s.stationIndex === null ? null : (s.stations[s.stationIndex] ?? null)));

  // Only when the station changes: whoever looks around on another page in between is not brought back
  useEffect(() => {
    if (station && station.path !== window.location.pathname) router.push(station.path);
  }, [station, router]);

  // Only when the page changes: right after „Weiter“ the old page is still open
  useEffect(() => useOnboardingStore.getState().followPage(pathname), [pathname]);

  const isOnPage = station !== null && pathname === station.path;
  useEffect(() => {
    if (!isOnPage || !station) return;
    const controller = new AbortController();
    const { signal } = controller;
    let current: HTMLElement | null = null;
    const find = () => station.elements.map(findVisible).find((element) => element !== null) ?? null;

    void (async () => {
      let isFirst = true;
      while (!signal.aborted) {
        // The page can load its content later or replace it, e.g. when a table is sorted
        const element = await waitUntil(() => {
          const found = find();
          return found !== current ? found : null;
        }, signal);
        if (!element) return;
        current?.removeAttribute(ATTRIBUTE);
        current = element;
        element.setAttribute(ATTRIBUTE, "");
        if (isFirst) element.scrollIntoView?.({ block: "nearest" });
        isFirst = false;
      }
    })();
    return () => {
      controller.abort();
      current?.removeAttribute(ATTRIBUTE);
    };
  }, [station, isOnPage]);
}
