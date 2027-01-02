import { useCallback, useEffect, useState } from "react";
import { sendText } from "../lib/androidApp.ts";
import { dateText } from "../lib/format.ts";
import { guest as noAccount } from "../lib/guest.ts";
import { joinTokens } from "../lib/invite.ts";
import { leavePlan, usePlanState } from "../lib/plan.ts";
import { useStore } from "../lib/store.tsx";
import { appUrl, errorText, supabase } from "../lib/supabase.ts";
import type { ShareTarget } from "../lib/types.ts";
import { NeedAccountSheet } from "./NeedAccount.tsx";
import { ErrorNote, Sheet, toast, useAction } from "./ui.tsx";

type Link = { token: string; expires_at: string };

const EXPLAIN = {
  cookbook: ["Wer eingeladen ist, sieht das Kochbuch immer aktuell, kann Rezepte darin bearbeiten und eigene hineinlegen.", "Wer eingeladen ist, sieht das Kochbuch immer aktuell, kann bewerten und Bemerkungen schreiben, aber nichts ändern."],
  recipe: ["Wer eingeladen ist, sieht dieses Rezept immer aktuell und kann es bearbeiten.", "Wer eingeladen ist, sieht dieses Rezept immer aktuell, kann bewerten und Bemerkungen schreiben, aber nichts ändern."],
  collection: ["Wer eingeladen ist, sieht alle deine Rezepte, auch künftige, und kann sie bearbeiten.", "Wer eingeladen ist, sieht alle deine Rezepte, auch künftige, kann bewerten und Bemerkungen schreiben, aber nichts ändern."],
  plan: "Ihr führt danach denselben Wochenplan und dieselbe Einkaufsliste. Beide können einplanen, ändern und abhaken. Eingeplante Rezepte sehen beide.",
};
const TITLE = { collection: "Ganze Sammlung teilen", plan: "Wochenplan teilen" };
const ALL_TEXT = "Ich teile meine Rezepte, den Wochenplan und die Einkaufsliste mit dir:";
const TEXT = { collection: "Ich teile meine Rezeptsammlung mit dir:", plan: "Planst du mit mir, was wir kochen? Hier ist mein Wochenplan:" };

export function ShareSheet(props: { target: ShareTarget; onClose: () => void }) {
  if (!noAccount) return <Share {...props} />;
  return <NeedAccountSheet title="Teilen geht nur mit Konto" onClose={props.onClose}>Zurzeit liegt alles nur auf diesem Gerät. Damit andere es sehen, braucht es ein Konto.</NeedAccountSheet>;
}

function Share({ target, onClose }: { target: ShareTarget; onClose: () => void }) {
  const store = useStore();
  const { me, people, members, recipeShares, collectionShares, refresh, removeMember } = store;
  const [link, setLink] = useState<Link | null | undefined>(undefined);
  const [edit, setEdit] = useState(true);
  // «Alle teilen» nimmt auf Wunsch den Wochenplan mit der Einkaufsliste mit
  const [planLink, setPlanLink] = useState<Link | null>(null);
  const [planToo, setPlanToo] = useState(true);
  const { busy, error, run, setError } = useAction();
  const plan = usePlanState(me);
  const targetId = target.kind === "collection" ? null : target.id;
  // Zum Plan einladen und entfernen darf nur, wem er gehört
  const guest = target.kind === "plan" && plan.owner !== me;

  const planId = target.kind === "collection" && plan.owner === me ? plan.id : "";
  const withPlan = !!planId && planToo;
  const planner = plan.owner && plan.owner !== me ? plan.members.find((m) => m.id === plan.owner)?.name : undefined;

  const current: { id: string; edit?: boolean }[] = target.kind === "cookbook"
    ? members.filter((m) => m.cookbook_id === target.id && m.user_id !== me).map((m) => ({ id: m.user_id, edit: m.role !== "viewer" }))
    : target.kind === "plan" ? plan.members.filter((m) => m.id !== me).map((m) => ({ id: m.id }))
    : target.kind === "recipe"
    ? recipeShares.filter((s) => s.recipe_id === target.id).map((s) => ({ id: s.user_id, edit: s.can_edit !== false }))
    : collectionShares.filter((s) => s.owner_id === me).map((s) => ({ id: s.member_id, edit: s.can_edit !== false }));

  const findLink = useCallback(async () => {
    let q = supabase.from("share_links").select("token,expires_at").eq("kind", target.kind).eq("can_edit", edit)
      .gt("expires_at", new Date(Date.now() + 86400000).toISOString());
    if (target.kind === "cookbook") q = q.eq("cookbook_id", targetId!);
    if (target.kind === "recipe") q = q.eq("recipe_id", targetId!);
    if (target.kind === "plan") q = q.eq("plan_id", targetId!);
    const { data, error } = await q.order("expires_at", { ascending: false }).limit(1);
    if (error) throw error;
    if (planId) {
      const found = await supabase.from("share_links").select("token,expires_at").eq("kind", "plan").eq("plan_id", planId)
        .gt("expires_at", new Date(Date.now() + 86400000).toISOString()).order("expires_at", { ascending: false }).limit(1);
      if (found.error) throw found.error;
      setPlanLink(found.data[0] ?? null);
    }
    setLink(data[0] ?? null);
  }, [target.kind, targetId, edit, planId]);

  useEffect(() => {
    if (guest) return;
    findLink().catch((e) => setError(errorText(e)));
  }, [findLink, setError, guest]);

  const create = () => run(async () => {
    if (withPlan && !planLink) {
      const made = await supabase.from("share_links").insert({ kind: "plan", plan_id: planId }).select("token,expires_at").single();
      if (made.error) throw made.error;
      setPlanLink(made.data);
    }
    if (link) return;
    const { data, error } = await supabase.from("share_links").insert({
      kind: target.kind,
      can_edit: edit,
      ...(target.kind === "cookbook" ? { cookbook_id: target.id } : {}),
      ...(target.kind === "recipe" ? { recipe_id: target.id } : {}),
      ...(target.kind === "plan" ? { plan_id: target.id } : {}),
    }).select("token,expires_at").single();
    if (error) throw error;
    setLink(data);
  });

  const complete = link && (!withPlan || planLink) ? link : null;
  const url = complete ? `${appUrl()}#/einladung/${joinTokens(complete.token, withPlan ? planLink!.token : undefined)}` : "";
  const expires = complete && withPlan && planLink!.expires_at < complete.expires_at ? planLink!.expires_at : complete?.expires_at;
  const send = async () => {
    const text = withPlan ? ALL_TEXT : target.kind === "collection" || target.kind === "plan" ? TEXT[target.kind]
      : target.kind === "cookbook" ? `Komm in mein Kochbuch «${target.name}»:` : `Ich teile das Rezept «${target.name}» mit dir:`;
    if (await sendText(text, { title: "Casserole", url })) return;
    try {
      await navigator.clipboard.writeText(url);
      toast("Link kopiert");
    } catch {
      setError("Kopieren ist hier nicht möglich. Markiere den Link und kopiere ihn von Hand.");
    }
  };

  const nameOf = (id: string) => people[id] ?? plan.members.find((m) => m.id === id)?.name ?? "Unbekannt";
  const remove = (userId: string) => run(async () => {
    if (target.kind === "cookbook") {
      await removeMember(target.id, userId);
    } else if (target.kind === "plan") {
      await leavePlan(me, userId);
      setLink(null); // Der alte Link gilt danach nicht mehr
    } else {
      const { error } = target.kind === "recipe"
        ? await supabase.from("recipe_shares").delete().eq("recipe_id", target.id).eq("user_id", userId)
        : await supabase.from("collection_shares").delete().eq("owner_id", me).eq("member_id", userId);
      if (error) throw error;
      // Sonst sähe die Person über den Wochenplan weiterhin Rezepte
      if (planId && plan.members.some((m) => m.id === userId)) {
        await leavePlan(me, userId);
        setPlanLink(null);
      }
    }
    await refresh();
    toast(`${nameOf(userId)} hat keinen Zugriff mehr`);
  });

  const allow = (userId: string, can: boolean) => run(async () => {
    const { data, error } = target.kind === "cookbook"
      ? await supabase.from("cookbook_members").update({ role: can ? "editor" : "viewer" }).eq("cookbook_id", target.id).eq("user_id", userId).select("user_id")
      : target.kind === "recipe"
      ? await supabase.from("recipe_shares").update({ can_edit: can }).eq("recipe_id", target.id).eq("user_id", userId).select("user_id")
      : await supabase.from("collection_shares").update({ can_edit: can }).eq("owner_id", me).eq("member_id", userId).select("member_id");
    if (error) throw error;
    if (!data.length) throw new Error("gone");
    await refresh();
    toast(`${nameOf(userId)} ${can ? "darf jetzt bearbeiten" : "kann jetzt nur noch ansehen"}`);
  });

  if (guest) {
    return (
      <Sheet title="Gemeinsamer Wochenplan" onClose={onClose}>
        <p className="muted">{EXPLAIN.plan.replace("danach ", "")}</p>
        <p>Mit dabei: {current.map((c) => nameOf(c.id)).join(", ")}. Einladen kann nur {nameOf(plan.owner)}.</p>
        <p className="small muted">Verlässt du den Plan, bekommst du eine eigene Kopie vom jetzigen Stand. Eure Änderungen gehen danach getrennte Wege.</p>
        <ErrorNote>{error}</ErrorNote>
        <button className="btn danger wide" disabled={busy} onClick={() => run(async () => {
          await leavePlan(me);
          await refresh();
          toast("Du planst jetzt wieder für dich");
          onClose();
        })}>Plan verlassen</button>
      </Sheet>
    );
  }

  return (
    <Sheet title={target.kind === "collection" || target.kind === "plan" ? TITLE[target.kind] : `«${target.name}» teilen`} onClose={onClose}>
      {target.kind !== "plan" && (
        <div className="chips" role="group" aria-label="Recht für Eingeladene">
          {[true, false].map((e) => (
            <button key={String(e)} type="button" className="chip" aria-pressed={edit === e} disabled={busy} onClick={() => {
              if (e === edit) return;
              setLink(undefined);
              setEdit(e);
            }}>{e ? "Darf bearbeiten" : "Nur ansehen"}</button>
          ))}
        </div>
      )}
      <p className="muted">{target.kind === "plan" ? EXPLAIN.plan : EXPLAIN[target.kind][edit ? 0 : 1]}</p>
      {planId && (
        <label className="check">
          <input type="checkbox" checked={planToo} disabled={busy} onChange={(e) => setPlanToo(e.target.checked)} />
          <span>Auch Wochenplan und Einkaufsliste<br /><span className="small muted">Ihr führt beides gemeinsam: Alle können einplanen, ändern und abhaken.</span></span>
        </label>
      )}
      {target.kind === "collection" && planner && <p className="small muted">Den Wochenplan führst du gemeinsam mit {planner}. Dazu einladen kann nur {planner}.</p>}
      {link !== undefined && !complete && <button className="btn primary wide" onClick={create} disabled={busy}>Einladungslink erstellen</button>}
      {complete && (
        <div className="stack-s">
          <input className="field" readOnly value={url} aria-label="Einladungslink" onFocus={(e) => e.target.select()} />
          <button className="btn primary wide" onClick={send}>Link verschicken</button>
          <p className="small muted">
            Gültig bis {dateText(expires!)}. Wer den Link hat, kann beitreten.{" "}
            <button className="text-btn" disabled={busy} onClick={() => run(async () => {
              const { error } = await supabase.from("share_links").delete().in("token", [complete.token, ...(withPlan ? [planLink!.token] : [])]);
              if (error) throw error;
              if (withPlan) setPlanLink(null);
              setLink(null);
              toast("Link deaktiviert");
            })}>Link deaktivieren</button>
          </p>
        </div>
      )}
      {target.kind === "plan" && <p className="small muted">Damit ihr auch aus allen Rezepten des anderen wählen könnt, teilt zusätzlich eure Sammlungen: oben mit «Alle teilen».</p>}
      <ErrorNote>{error}</ErrorNote>
      {current.length > 0 && (
        <>
          <h3>Hat Zugriff</h3>
          <ul className="rows">
            {current.map(({ id, edit: can }) => (
              <li key={id}>
                <span>{nameOf(id)}{target.kind === "collection" && plan.members.some((m) => m.id === id) && <span className="small muted share-plan">plant mit</span>}</span>
                {can !== undefined && (
                  <select className="field small-field" aria-label={`Recht von ${nameOf(id)}`} value={can ? "1" : "0"} disabled={busy} onChange={(e) => void allow(id, e.target.value === "1")}>
                    <option value="1">Darf bearbeiten</option>
                    <option value="0">Nur ansehen</option>
                  </select>
                )}
                <button className="text-btn" disabled={busy} onClick={() => remove(id)}>Entfernen</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  );
}
