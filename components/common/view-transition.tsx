/// <reference types="react/canary" />
import * as React from "react";

/**
 * Reacts <ViewTransition>. Next bringt eine React-Version mit, die es kennt; das installierte `react` (Jest) kennt es
 * noch nicht, dort bleibt nur der Inhalt.
 */
export function ViewTransition(props: React.ViewTransitionProps) {
  const Komponente = (React as { ViewTransition?: React.ExoticComponent<React.ViewTransitionProps> }).ViewTransition;
  return Komponente ? <Komponente {...props} /> : <>{props.children}</>;
}
