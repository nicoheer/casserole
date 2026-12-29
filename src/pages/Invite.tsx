import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Pot } from "../components/Pot.tsx";
import { Empty, ErrorNote, useAction } from "../components/ui.tsx";
import { useStore } from "../lib/store.tsx";
import { errorText, supabase } from "../lib/supabase.ts";

type Peek = { kind: "cookbook" | "collection" | "recipe"; inviter: string; name: string | null; own: boolean };

export function Invite() {
  const { token = "" } = useParams();
  const { refresh } = useStore();
  const navigate = useNavigate();
  const [peek, setPeek] = useState<Peek | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [back, setBack] = useState(false);
  const { busy, error, run } = useAction();

  useEffect(() => {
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
          <p>Schick ihn der Person, mit der du teilen möchtest.</p>
          <Link className="btn" to="/">Zu meinen Rezepten</Link>
        </Empty>
      </main>
    );
  }

  const what = { cookbook: `das Kochbuch «${peek.name}»`, recipe: `das Rezept «${peek.name}»`, collection: "die ganze Rezeptsammlung" }[peek.kind];
  return (
    <main className="page working">
      <Pot categories={["dessert"]} />
      <h1>{peek.inviter} teilt mit dir {what}</h1>
      <p className="muted">Du siehst immer den aktuellen Stand und kannst mitbearbeiten.</p>
      {peek.kind === "collection" && (
        <label className="check">
          <input type="checkbox" checked={back} onChange={(e) => setBack(e.target.checked)} />
          <span>Im Gegenzug alle meine Rezepte mit {peek.inviter} teilen</span>
        </label>
      )}
      <ErrorNote>{error}</ErrorNote>
      <button className="btn primary" disabled={busy} onClick={() => run(async () => {
        const { data, error } = await supabase.rpc("accept_share_link", { p_token: token, p_share_back: back });
        if (error) throw error;
        await refresh();
        navigate(data.kind === "cookbook" ? `/kochbuch/${data.cookbook_id}` : data.kind === "recipe" ? `/rezept/${data.recipe_id}` : "/", { replace: true });
      })}>Einladung annehmen</button>
    </main>
  );
}
