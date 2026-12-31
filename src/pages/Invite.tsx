import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Pot } from "../components/Pot.tsx";
import { Empty, ErrorNote, useAction } from "../components/ui.tsx";
import { guest } from "../lib/guest.ts";
import { syncPlan, usePlanState } from "../lib/plan.ts";
import { forgetInvite } from "../lib/invite.ts";
import { useStore } from "../lib/store.tsx";
import { errorText, supabase } from "../lib/supabase.ts";

type Peek = { kind: "cookbook" | "collection" | "recipe" | "plan"; inviter: string; name: string | null; own: boolean; can_edit?: boolean };

export function Invite() {
  // Ohne Konto geöffnet: Beim Neuladen führt der Link zur Anmeldung, siehe guest.ts
  if (guest) {
    location.reload();
    return null;
  }
  return <Invitation />;
}

function Invitation() {
  const { token = "" } = useParams();
  const { refresh, me } = useStore();
  const plan = usePlanState(me);
  const partners = plan.members.filter((m) => m.id !== me).map((m) => m.name);
  const navigate = useNavigate();
  const [peek, setPeek] = useState<Peek | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [back, setBack] = useState(false);
  const { busy, error, run } = useAction();

  useEffect(() => {
    forgetInvite();
    supabase.rpc("peek_share_link", { p_token: token }).then(({ data, error }) => {
      if (error) setLoadError(errorText(error));
      else setPeek(data);
    });
  }, [token]);

  if (loadError) return <main className="page narrow"><ErrorNote>{loadError}</ErrorNote></main>;
  if (peek === undefined) return <main className="page" aria-busy="true" />;
  if (peek === null) {
    return (
      <main className="page">
        <Empty title="Dieser Link gilt nicht mehr">
          <p>Er ist abgelaufen oder wurde deaktiviert. Bitte um einen neuen.</p>
          <Link className="btn" to="/">Zu meinen Rezepten</Link>
        </Empty>
      </main>
    );
  }
  if (peek.own) {
    return (
      <main className="page">
        <Empty title="Das ist dein eigener Link">
          <p>Schicke ihn der Person, mit der du teilen möchtest.</p>
          <Link className="btn" to="/">Zu meinen Rezepten</Link>
        </Empty>
      </main>
    );
  }

  const what = { cookbook: `das Kochbuch «${peek.name}»`, recipe: `das Rezept «${peek.name}»`, collection: "die ganze Rezeptsammlung", plan: "den Wochenplan" }[peek.kind];
  return (
    <main className="page working">
      <Pot categories={["dessert"]} />
      <h1>{peek.inviter} teilt mit dir {what}</h1>
      <p className="muted">
        {peek.kind === "plan"
          ? "Ihr führt danach denselben Wochenplan und dieselbe Einkaufsliste. Beide können einplanen, ändern und abhaken."
          : peek.can_edit === false ? "Du siehst immer den aktuellen Stand, kannst bewerten und Bemerkungen schreiben." : "Du siehst immer den aktuellen Stand und kannst mitbearbeiten."}
      </p>
      {peek.kind === "plan" && !busy && (
        <p className="note">
          {partners.length
            ? `Du planst schon gemeinsam mit ${partners.join(", ")}. Diesen Plan verlässt du damit.`
            : `Was du schon geplant hast, füllt die freien Tage. Rezepte, die du einplanst, kann ${peek.inviter} sehen.`}
        </p>
      )}
      {peek.kind === "collection" && (
        <label className="check">
          <input type="checkbox" checked={back} onChange={(e) => setBack(e.target.checked)} />
          <span>Im Gegenzug alle meine Rezepte mit {peek.inviter} teilen</span>
        </label>
      )}
      <ErrorNote>{error}</ErrorNote>
      <button className="btn primary" disabled={busy} onClick={() => run(async () => {
        if (peek.kind === "plan") await syncPlan(me); // zuerst senden, was noch zum eigenen Plan gehört
        const { data, error } = await supabase.rpc("accept_share_link", { p_token: token, p_share_back: back });
        if (error) throw error;
        if (peek.kind === "plan") await syncPlan(me);
        await refresh();
        navigate(data.kind === "cookbook" ? `/kochbuch/${data.cookbook_id}` : data.kind === "recipe" ? `/rezept/${data.recipe_id}` : data.kind === "plan" ? "/woche" : "/", { replace: true });
      })}>Einladung annehmen</button>
    </main>
  );
}
