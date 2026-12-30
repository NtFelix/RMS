"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, LogOut, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { ROUTES } from "@/lib/constants";
import { formatDatum } from "@/lib/format-datum";
import { createClient } from "@/utils/supabase/client";

type Stand = { art: "laedt" | "fehler" } | { art: "vorgemerkt"; loeschenAb: string };

/** Einzige Seite, die ein zur Löschung vorgemerktes Konto noch erreicht (siehe requireActiveSubscription). */
export default function KontoLoeschungPage() {
  const router = useRouter();
  const [stand, setStand] = useState<Stand>({ art: "laedt" });
  const [laeuft, setLaeuft] = useState(false);

  useEffect(() => {
    let aktuell = true;
    const laden = async () => {
      const { data, error } = await createClient().from("Konto_Loeschungen").select("loeschen_ab").maybeSingle();
      if (!aktuell) return;
      if (error) {
        console.error("Failed to load scheduled account deletion:", error);
        setStand({ art: "fehler" });
      } else if (data) {
        setStand({ art: "vorgemerkt", loeschenAb: data.loeschen_ab });
      } else {
        router.replace(ROUTES.HOME);
      }
    };
    laden();
    return () => {
      aktuell = false;
    };
  }, [router]);

  const zuruecknehmen = async () => {
    setLaeuft(true);
    const { data: zurueckgenommen, error } = await createClient().rpc("kontoloeschung_zuruecknehmen");
    if (error || !zurueckgenommen) {
      if (error) console.error("Failed to revoke account deletion:", error);
      toast({
        title: "Fehler",
        description: error
          ? "Die Löschung konnte nicht zurückgenommen werden. Bitte versuchen Sie es noch einmal."
          : "Die Frist ist abgelaufen. Die Löschung lässt sich nicht mehr zurücknehmen.",
        variant: "destructive",
      });
      setLaeuft(false);
      return;
    }
    toast({ title: "Löschung zurückgenommen", description: "Ihr Konto und Ihre Daten bleiben erhalten.", variant: "success" });
    router.replace(ROUTES.HOME);
  };

  const abmelden = async () => {
    setLaeuft(true);
    const { error } = await createClient().auth.signOut();
    if (error) console.error("Error signing out:", error);
    router.push(ROUTES.LOGIN);
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-background p-4 text-foreground">
      <Card className="max-w-md w-full shadow-lg rounded-[2.5rem]">
        <CardHeader className="text-center pb-2">
          <div className="mx-auto mb-6 bg-destructive/10 p-6 rounded-full w-fit">
            <Trash2 size={48} className="text-destructive" />
          </div>
          <CardTitle className="text-3xl font-bold">{stand.art === "vorgemerkt" ? "Ihr Konto wird gelöscht" : "Kontolöschung"}</CardTitle>
          <CardDescription className="mt-3 text-base">
            {stand.art === "laedt" && "Wird geladen …"}
            {stand.art === "fehler" && "Der Stand der Löschung konnte nicht geladen werden. Bitte laden Sie die Seite neu."}
            {stand.art === "vorgemerkt" && `Am ${formatDatum(stand.loeschenAb)} werden Ihr Konto und Ihre Daten endgültig gelöscht.`}
          </CardDescription>
        </CardHeader>
        {stand.art === "vorgemerkt" && (
          <CardContent className="pb-8 pt-4 text-sm leading-relaxed text-muted-foreground">
            Bis dahin können Sie die Löschung zurücknehmen. Danach gilt:
            <ul className="mt-3 list-disc space-y-1.5 pl-5">
              <li>Sie und die gesperrten Mitglieder haben wieder Zugriff.</li>
              <li>Ihr Abo ist beendet. Ein bezahltes Abo buchen Sie neu.</li>
              <li>API-Schlüssel bleiben pausiert, bis Sie sie fortsetzen.</li>
              <li>Eine bereits übertragene Organisation bleibt beim neuen Inhaber.</li>
            </ul>
          </CardContent>
        )}
        <CardFooter className="flex flex-col gap-4 px-8 pb-8">
          {stand.art === "vorgemerkt" && (
            <Button size="lg" className="w-full h-12 rounded-2xl" onClick={zuruecknehmen} disabled={laeuft}>
              {laeuft ? <Loader2 className="mr-2 h-5 w-5 animate-spin" /> : <Undo2 className="mr-2 h-5 w-5" />}
              Löschung zurücknehmen
            </Button>
          )}
          <Button variant="outline" size="lg" className="w-full h-12 rounded-2xl" onClick={abmelden} disabled={laeuft}>
            <LogOut className="mr-2 h-4 w-4" />
            Abmelden
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
