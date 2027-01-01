import { Suspense } from "react";
import { redirect } from "next/navigation";
import { ladeHaeuserListe } from "@/lib/server/haeuser-liste";
import HaeuserClientView from "./client-wrapper";
import { HaeuserLadefehler } from "./ladefehler";
import { HaeuserLaden } from "./laden";

/** Die Häuser als Tabelle; die Karte derselben Häuser steht auf /objekte. */
export default function HaeuserPage() {
  return (
    <Suspense fallback={<HaeuserLaden />}>
      <HaeuserContent />
    </Suspense>
  );
}

async function HaeuserContent() {
  const liste = await ladeHaeuserListe();
  if (liste.status === "keinRecht") redirect("/unauthorized");
  if (liste.status === "fehler") return <HaeuserLadefehler />;
  return <HaeuserClientView enrichedHaeuser={liste.haeuser} {...liste.rechte} />;
}
