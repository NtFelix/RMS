import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import ApiKeysSection, { type ApiKeysSectionProps } from "@/components/settings/api-keys-section";

const mockToast = jest.fn();
jest.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mockToast }) }));
jest.mock("@/components/settings/api-keys/api-key-usage-section", () => ({ __esModule: true, default: () => null }));

// Radix-Checkboxen messen ihre Größe, jsdom kennt ResizeObserver nicht.
global.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const HOUSES = [
  { id: "haus-1", name: "Musterhaus A" },
  { id: "haus-2", name: "Musterhaus B" },
];

const REQUEST = {
  id: "key-1",
  organisation_id: "org-1",
  mitglied_id: "mitglied-1",
  name: "Testprogramm",
  key_prefix: null,
  environment: "live",
  status: "ausstehend",
  erstellt_von: "user-member",
  ersteller_email: "mitglied@example.com",
  ersteller_status: "aktiv",
  angefragte_berechtigungen: { module: { haeuser: ["ansehen", "bearbeiten"], mieter: ["ansehen"] }, haeuser: ["haus-1"] },
  berechtigungen: null,
  expires_at: null,
  last_used_at: null,
  pausiert_grund: null,
  erstellt_am: "2026-01-10T08:00:00Z",
  geaendert_am: "2026-01-10T08:00:00Z",
};

const REQUESTED = { module: { haeuser: { ansehen: true, bearbeiten: true }, mieter: { ansehen: true } }, haeuser: ["haus-1"] };

let responses: Record<string, { status: number; body: unknown }>;
const mockFetch = jest.fn(async (url: string, init?: RequestInit) => {
  const { status, body } = responses[`${init?.method ?? "GET"} ${url}`] ?? { status: 200, body: { success: true } };
  return { ok: status < 400, status, json: async () => body };
});

const URL_BASE = "/api/einstellungen/api-keys";
const sentBody = (method: string, url: string) => {
  const call = mockFetch.mock.calls.find(([u, init]) => u === url && init?.method === method);
  return call ? JSON.parse(String(call[1]?.body)) : undefined;
};

function renderSection(props: Partial<ApiKeysSectionProps> = {}, keys: unknown[] = [REQUEST]) {
  responses[`GET ${URL_BASE}`] ??= { status: 200, body: keys };
  return render(
    <ApiKeysSection
      currentUserId="user-owner"
      canRequest
      canApprove
      ownPermissions={null}
      houses={HOUSES}
      ownHouseIds={null}
      {...props}
    />
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  responses = {};
  global.fetch = mockFetch as unknown as typeof fetch;
});

describe("Antrag genehmigen", () => {
  beforeEach(() => {
    responses[`POST ${URL_BASE}/key-1/genehmigen`] = { status: 200, body: { plaintext: "platzhalter-klartext" } };
  });

  it("gibt mit einem Klick genau die beantragten Rechte und Häuser frei und nennt den Empfänger", async () => {
    renderSection();
    fireEvent.click(await screen.findByRole("button", { name: "Genehmigen" }));

    expect(await screen.findByDisplayValue("platzhalter-klartext")).toBeInTheDocument();
    expect(sentBody("POST", `${URL_BASE}/key-1/genehmigen`)).toEqual({ berechtigungen: REQUESTED, environment: "live" });
    expect(screen.getByText(/Dieser Schlüssel ist für mitglied@example.com/)).toBeInTheDocument();
  });

  it("öffnet die Prüfung mit den beantragten Werten vorbelegt (vorher: leer und alle Häuser)", async () => {
    renderSection();
    fireEvent.click(await screen.findByRole("button", { name: "Anpassen" }));
    const sheet = await screen.findByRole("dialog");

    expect(within(sheet).queryByText("Alle Häuser")).not.toBeInTheDocument();
    expect(within(sheet).getByText("Musterhaus A")).toBeInTheDocument();
    expect(within(sheet).queryByText("Musterhaus B")).not.toBeInTheDocument();

    fireEvent.click(within(sheet).getByRole("button", { name: "Genehmigen" }));
    await screen.findByDisplayValue("platzhalter-klartext");
    expect(sentBody("POST", `${URL_BASE}/key-1/genehmigen`).berechtigungen).toEqual(REQUESTED);
  });

  describe("mit bekannten Rechten des Antragstellers", () => {
    const openReview = async () => {
      responses[`GET ${URL_BASE}/key-1/freigabe-grenze`] = {
        status: 200,
        body: {
          erweiterbar: true,
          berechtigungen: { module: { haeuser: { ansehen: true, bearbeiten: true }, mieter: { ansehen: true }, aufgaben: { ansehen: true, erstellen: true } } },
          haeuser: ["haus-1", "haus-2"],
        },
      };
      renderSection();
      fireEvent.click(await screen.findByRole("button", { name: "Anpassen" }));
      return screen.findByRole("dialog");
    };
    const approve = async (sheet: HTMLElement) => {
      fireEvent.click(within(sheet).getByRole("button", { name: "Genehmigen" }));
      await screen.findByDisplayValue("platzhalter-klartext");
      return sentBody("POST", `${URL_BASE}/key-1/genehmigen`);
    };

    it("ergänzt Module und Häuser, zeigt das vor der Freigabe an und sendet es ausdrücklich mit", async () => {
      const sheet = await openReview();
      expect(within(sheet).queryByText("Zusätzlich zum Antrag:")).not.toBeInTheDocument();

      fireEvent.click(within(sheet).getByRole("checkbox", { name: "Alle Rechte für Aufgaben" }));
      fireEvent.click(within(sheet).getByRole("checkbox", { name: "Musterhaus B" }));

      expect(within(sheet).getByRole("status")).toHaveTextContent("Zusätzlich zum Antrag: Aufgaben (Ansehen, Erstellen), Musterhaus B");
      expect(within(sheet).getByRole("checkbox", { name: "Aufgaben: Ansehen (ergänzt)" })).toBeChecked();
      expect(await approve(sheet)).toEqual({
        berechtigungen: {
          module: { ...REQUESTED.module, aufgaben: { ansehen: true, erstellen: true } },
          haeuser: ["haus-1", "haus-2"],
        },
        environment: "live",
        erweitern: true,
      });
    });

    it("bietet nichts an, was der Antragsteller selbst nicht darf", async () => {
      const sheet = await openReview();
      expect(within(sheet).queryByRole("checkbox", { name: "Alle Rechte für Finanzen" })).not.toBeInTheDocument();
      expect(within(sheet).getByRole("checkbox", { name: "Mieter: Löschen" })).toBeDisabled();
      expect(within(sheet).queryByText("Alle Häuser")).not.toBeInTheDocument();
    });

    it("sendet ohne Ergänzung kein erweitern", async () => {
      const sheet = await openReview();
      fireEvent.click(within(sheet).getByRole("checkbox", { name: "Alle Rechte für Mieter" }));
      expect(await approve(sheet)).toEqual({
        berechtigungen: { module: { haeuser: REQUESTED.module.haeuser }, haeuser: ["haus-1"] },
        environment: "live",
      });
    });
  });

  it("lässt sich auch prüfen, wenn die Rechte des Antragstellers nicht ladbar sind, dann nur einschränkend", async () => {
    responses[`GET ${URL_BASE}/key-1/freigabe-grenze`] = { status: 400, body: { error: "Fehler" } };
    renderSection();
    fireEvent.click(await screen.findByRole("button", { name: "Anpassen" }));
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByText(/konnten nicht geladen werden/)).toBeInTheDocument();
    expect(within(sheet).queryByRole("checkbox", { name: "Alle Rechte für Aufgaben" })).not.toBeInTheDocument();
  });

  describe("wenn dem Antragsteller inzwischen Rechte fehlen", () => {
    const LIMIT = { erweiterbar: true, berechtigungen: { module: { haeuser: { ansehen: true } } }, haeuser: ["haus-1"] };

    it("gibt nicht still weniger frei, sondern öffnet die Prüfung mit einem Hinweis", async () => {
      responses[`GET ${URL_BASE}/key-1/freigabe-grenze`] = { status: 200, body: LIMIT };
      renderSection();
      fireEvent.click(await screen.findByRole("button", { name: "Genehmigen" }));

      const sheet = await screen.findByRole("dialog");
      expect(within(sheet).getByRole("status")).toHaveTextContent(
        "Beantragt, aber nicht möglich: Häuser (Bearbeiten), Mieter (Ansehen)."
      );
      expect(sentBody("POST", `${URL_BASE}/key-1/genehmigen`)).toBeUndefined();
    });

    it("nennt nach der Freigabe, was die Datenbank nicht erteilt hat", async () => {
      responses[`GET ${URL_BASE}/key-1/freigabe-grenze`] = { status: 200, body: { erweiterbar: false } };
      responses[`POST ${URL_BASE}/key-1/genehmigen`].body = {
        plaintext: "platzhalter-klartext",
        berechtigungen: { module: { haeuser: { ansehen: true, bearbeiten: true } }, haeuser: ["haus-1"] },
      };
      renderSection();
      fireEvent.click(await screen.findByRole("button", { name: "Genehmigen" }));
      expect(await screen.findByText("Nicht freigegeben:")).toBeInTheDocument();
      expect(screen.getByRole("status")).toHaveTextContent("Nicht freigegeben: Mieter (Ansehen).");
    });

    it("zeigt ohne Abweichung keinen Hinweis", async () => {
      responses[`POST ${URL_BASE}/key-1/genehmigen`].body = { plaintext: "platzhalter-klartext", berechtigungen: REQUESTED };
      renderSection();
      fireEvent.click(await screen.findByRole("button", { name: "Genehmigen" }));
      await screen.findByDisplayValue("platzhalter-klartext");
      expect(screen.queryByText("Nicht freigegeben:")).not.toBeInTheDocument();
    });
  });

  it("sperrt während einer Aktion alle übrigen, damit kein anderer Antrag das Formular ersetzt", async () => {
    let release = () => {};
    const original = mockFetch.getMockImplementation()!;
    mockFetch.mockImplementation(async (url, init) => {
      if (url.endsWith("/freigabe-grenze")) await new Promise<void>((resolve) => (release = resolve));
      return original(url, init);
    });
    try {
      renderSection({}, [REQUEST, { ...REQUEST, id: "key-2", name: "Zweites Programm" }]);
      const [first, second] = await screen.findAllByRole("button", { name: "Anpassen" });
      fireEvent.click(first);

      await waitFor(() => expect(second).toBeDisabled());
      expect(screen.getByRole("button", { name: "Schlüssel erstellen" })).toBeDisabled();
      expect(first.querySelector(".animate-spin")).toBeInTheDocument();
      expect(document.querySelectorAll(".animate-spin")).toHaveLength(1);

      release();
      expect(within(await screen.findByRole("dialog")).getByText("Testprogramm")).toBeInTheDocument();
      await waitFor(() => expect(second).toBeEnabled());
    } finally {
      mockFetch.mockImplementation(original);
    }
  });

  it("bietet bei inaktivem Antragsteller nur die Ablehnung an", async () => {
    renderSection({}, [{ ...REQUEST, ersteller_status: "inaktiv" }]);
    expect(await screen.findByRole("button", { name: "Genehmigen" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Anpassen" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Ablehnen" })).toBeEnabled();
  });

  it("bestätigt das Kopieren und schließt erst danach", async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderSection();
    fireEvent.click(await screen.findByRole("button", { name: "Genehmigen" }));
    fireEvent.click(await screen.findByRole("button", { name: "Kopieren" }));
    fireEvent.click(await screen.findByRole("button", { name: "Kopiert, schließen" }));

    expect(writeText).toHaveBeenCalledWith("platzhalter-klartext");
    await waitFor(() => expect(screen.queryByDisplayValue("platzhalter-klartext")).not.toBeInTheDocument());
  });
});

describe("Schlüssel anlegen und beantragen", () => {
  it("erstellt für Genehmigende in einem Schritt", async () => {
    responses[`POST ${URL_BASE}`] = { status: 201, body: { id: "key-2", freigegeben: true, plaintext: "platzhalter-klartext" } };
    renderSection({}, []);
    fireEvent.click(await screen.findByRole("button", { name: "Schlüssel erstellen" }));
    fireEvent.change(await screen.findByLabelText("Name des Schlüssels"), { target: { value: "Auswertung" } });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Schlüssel erstellen" }));

    expect(await screen.findByDisplayValue("platzhalter-klartext")).toBeInTheDocument();
    expect(sentBody("POST", URL_BASE)).toMatchObject({ name: "Auswertung", direkt_freigeben: true });
  });

  it("meldet eine fehlgeschlagene Freigabe, statt einen aktiven Schlüssel vorzutäuschen", async () => {
    responses[`POST ${URL_BASE}`] = { status: 201, body: { id: "key-2", freigegeben: false, error: "Keine Berechtigung" } };
    renderSection({}, []);
    fireEvent.click(await screen.findByRole("button", { name: "Schlüssel erstellen" }));
    fireEvent.change(await screen.findByLabelText("Name des Schlüssels"), { target: { value: "Auswertung" } });
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Schlüssel erstellen" }));

    await waitFor(() =>
      expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: "Schlüssel noch nicht aktiv", variant: "destructive" }))
    );
  });

  it("beantragt für Mitglieder nur eigene Rechte und Häuser und ohne direkte Freigabe", async () => {
    responses[`POST ${URL_BASE}`] = { status: 201, body: { id: "key-2", success: true } };
    renderSection({ canApprove: false, ownPermissions: { haeuser: { ansehen: true } }, ownHouseIds: ["haus-2"] }, []);
    fireEvent.click(await screen.findByRole("button", { name: "Schlüssel beantragen" }));
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).queryByText("Alle Häuser")).not.toBeInTheDocument();

    fireEvent.change(within(sheet).getByLabelText("Name des Schlüssels"), { target: { value: "Auswertung" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Antrag senden" }));

    await waitFor(() => expect(sentBody("POST", URL_BASE)).toBeDefined());
    const body = sentBody("POST", URL_BASE);
    expect(body.angefragte_berechtigungen).toEqual({ module: { haeuser: { ansehen: true } }, haeuser: ["haus-2"] });
    expect(body).not.toHaveProperty("direkt_freigeben");
  });

  it("gibt einem Modul mit einem Klick alle Rechte", async () => {
    responses[`POST ${URL_BASE}`] = { status: 201, body: { id: "key-2", freigegeben: true, plaintext: "platzhalter-klartext" } };
    renderSection({}, []);
    fireEvent.click(await screen.findByRole("button", { name: "Schlüssel erstellen" }));
    fireEvent.change(await screen.findByLabelText("Name des Schlüssels"), { target: { value: "Auswertung" } });
    fireEvent.click(screen.getByRole("checkbox", { name: "Alle Rechte für Finanzen" }));
    fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Schlüssel erstellen" }));

    await screen.findByDisplayValue("platzhalter-klartext");
    expect(sentBody("POST", URL_BASE).angefragte_berechtigungen.module.finanzen).toEqual({
      ansehen: true,
      erstellen: true,
      bearbeiten: true,
      loeschen: true,
    });
  });

  it("holt eine Fehlermeldung außerhalb des sichtbaren Bereichs heran", async () => {
    const scrollIntoView = jest.fn(function (this: Element) {
      return this.textContent;
    });
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = scrollIntoView;
    try {
      renderSection({}, []);
      fireEvent.click(await screen.findByRole("button", { name: "Schlüssel erstellen" }));
      const sheet = await screen.findByRole("dialog");
      fireEvent.change(within(sheet).getByLabelText("Name des Schlüssels"), { target: { value: "Auswertung" } });
      fireEvent.click(within(sheet).getByRole("checkbox", { name: /Alle Häuser/ }));
      fireEvent.click(within(sheet).getByRole("button", { name: "Schlüssel erstellen" }));
      expect(scrollIntoView).toHaveReturnedWith("Wählen Sie mindestens ein Haus aus.");
      expect(sentBody("POST", URL_BASE)).toBeUndefined();
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });

  it("sendet ohne Namen nichts und zeigt den Fehler am Feld", async () => {
    renderSection({}, []);
    fireEvent.click(await screen.findByRole("button", { name: "Schlüssel erstellen" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Schlüssel erstellen" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Bitte geben Sie einen Namen ein.");
    expect(sentBody("POST", URL_BASE)).toBeUndefined();
  });
});

describe("Sicht ohne Genehmigungsrecht", () => {
  it("zeigt keine Freigabe und erlaubt das Zurückziehen", async () => {
    renderSection({ canApprove: false });
    fireEvent.click(await screen.findByRole("button", { name: "Zurückziehen" }));
    await waitFor(() => expect(mockFetch).toHaveBeenCalledWith(`${URL_BASE}/key-1`, expect.objectContaining({ method: "DELETE" })));
    expect(screen.queryByRole("button", { name: "Genehmigen" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ablehnen" })).not.toBeInTheDocument();
  });

  it("zeigt ohne Antragsrecht keine Schaltfläche, sondern den Hinweis", async () => {
    renderSection({ canApprove: false, canRequest: false }, []);
    expect(await screen.findByText(/Sie dürfen keine Schlüssel beantragen/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Schlüssel beantragen" })).not.toBeInTheDocument();
  });
});

describe("Liste nicht ladbar", () => {
  it("behauptet nicht, es gäbe keine Schlüssel, und lädt auf Wunsch neu", async () => {
    responses[`GET ${URL_BASE}`] = { status: 500, body: null };
    renderSection();
    expect(await screen.findByText("Die API-Schlüssel konnten nicht geladen werden.")).toBeInTheDocument();
    expect(screen.queryByText("Keine aktiven Schlüssel")).not.toBeInTheDocument();

    responses[`GET ${URL_BASE}`] = { status: 200, body: [REQUEST] };
    fireEvent.click(await screen.findByRole("button", { name: "Erneut versuchen" }));
    expect(await screen.findByText("Testprogramm")).toBeInTheDocument();
  });
});

describe("Bestehende Schlüssel", () => {
  const ACTIVE = { ...REQUEST, status: "aktiv", key_prefix: "mie_live_x", berechtigungen: REQUEST.angefragte_berechtigungen };

  it("widerruft erst nach Bestätigung und lässt die Seite nach dem Abbrechen bedienbar", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    renderSection({}, [ACTIVE]);
    const openConfirmation = async () => {
      await user.click(await screen.findByRole("button", { name: "Aktionen für API-Schlüssel Testprogramm" }));
      await user.click(await screen.findByRole("menuitem", { name: "Endgültig widerrufen" }));
      return screen.findByRole("alertdialog");
    };

    await user.click(within(await openConfirmation()).getByRole("button", { name: "Abbrechen" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(document.body.style.pointerEvents).not.toBe("none");
    expect(mockFetch).not.toHaveBeenCalledWith(`${URL_BASE}/key-1/widerrufen`, expect.anything());

    await user.click(within(await openConfirmation()).getByRole("button", { name: "Widerrufen" }));
    await waitFor(() =>
      expect(mockFetch).toHaveBeenCalledWith(`${URL_BASE}/key-1/widerrufen`, expect.objectContaining({ method: "POST" }))
    );
  });

  it("bietet Mitgliedern ohne Genehmigungsrecht keinen Widerruf an", async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    renderSection({ canApprove: false }, [ACTIVE]);
    await user.click(await screen.findByRole("button", { name: "Aktionen für API-Schlüssel Testprogramm" }));
    expect(await screen.findByRole("menuitem", { name: "Pausieren" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Endgültig widerrufen" })).not.toBeInTheDocument();
  });
});
