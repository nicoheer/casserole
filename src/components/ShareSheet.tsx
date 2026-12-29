import { useCallback, useEffect, useState } from "react";
import { dateText } from "../lib/format.ts";
import { useStore } from "../lib/store.tsx";
import { appUrl, errorText, supabase } from "../lib/supabase.ts";
import type { ShareTarget } from "../lib/types.ts";
import { ErrorNote, Sheet, toast, useAction } from "./ui.tsx";

type Link = { token: string; expires_at: string };

const EXPLAIN = {
  cookbook: "Alle im Kochbuch sehen den aktuellen Stand, können Rezepte bearbeiten und eigene hineinlegen.",
  recipe: "Wer eingeladen ist, sieht dieses Rezept immer aktuell und kann es bearbeiten.",
  collection: "Wer eingeladen ist, sieht alle deine Rezepte, auch künftige, und kann sie bearbeiten.",
};

export function ShareSheet({ target, onClose }: { target: ShareTarget; onClose: () => void }) {
  const store = useStore();
  const { me, people, members, recipeShares, collectionShares, refresh, removeMember } = store;
  const [link, setLink] = useState<Link | null | undefined>(undefined);
  const { busy, error, run, setError } = useAction();
  const targetId = target.kind === "collection" ? null : target.id;

  const current = target.kind === "cookbook"
    ? members.filter((m) => m.cookbook_id === target.id && m.user_id !== me).map((m) => m.user_id)
    : target.kind === "recipe"
    ? recipeShares.filter((s) => s.recipe_id === target.id).map((s) => s.user_id)
    : collectionShares.filter((s) => s.owner_id === me).map((s) => s.member_id);

  const findLink = useCallback(async () => {
    let q = supabase.from("share_links").select("token,expires_at").eq("kind", target.kind)
      .gt("expires_at", new Date(Date.now() + 86400000).toISOString());
    if (target.kind === "cookbook") q = q.eq("cookbook_id", targetId!);
    if (target.kind === "recipe") q = q.eq("recipe_id", targetId!);
    const { data, error } = await q.order("expires_at", { ascending: false }).limit(1);
    if (error) throw error;
    setLink(data[0] ?? null);
  }, [target.kind, targetId]);

  useEffect(() => {
    findLink().catch((e) => setError(errorText(e)));
  }, [findLink, setError]);

  const create = () => run(async () => {
    const { data, error } = await supabase.from("share_links").insert({
      kind: target.kind,
      ...(target.kind === "cookbook" ? { cookbook_id: target.id } : {}),
      ...(target.kind === "recipe" ? { recipe_id: target.id } : {}),
    }).select("token,expires_at").single();
    if (error) throw error;
    setLink(data);
  });

  const url = link ? `${appUrl()}#/einladung/${link.token}` : "";
  const send = async () => {
    const text = target.kind === "collection"
      ? "Ich teile meine Rezeptsammlung mit dir:"
      : target.kind === "cookbook" ? `Komm in mein Kochbuch «${target.name}»:` : `Ich teile das Rezept «${target.name}» mit dir:`;
    if (navigator.share) {
      try {
        return await navigator.share({ title: "Casserole", text, url });
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast("Link kopiert");
    } catch {
      setError("Kopieren ist hier nicht möglich. Markier den Link und kopier ihn von Hand.");
    }
  };

  const remove = (userId: string) => run(async () => {
    if (target.kind === "cookbook") {
      await removeMember(target.id, userId);
    } else {
      const { error } = target.kind === "recipe"
        ? await supabase.from("recipe_shares").delete().eq("recipe_id", target.id).eq("user_id", userId)
        : await supabase.from("collection_shares").delete().eq("owner_id", me).eq("member_id", userId);
      if (error) throw error;
    }
    await refresh();
    toast(`${people[userId] ?? "Person"} hat keinen Zugriff mehr`);
  });

  return (
    <Sheet title={target.kind === "collection" ? "Ganze Sammlung teilen" : `«${target.name}» teilen`} onClose={onClose}>
      <p className="muted">{EXPLAIN[target.kind]}</p>
      {link === null && <button className="btn primary wide" onClick={create} disabled={busy}>Einladungslink erstellen</button>}
      {link && (
        <div className="stack-s">
          <input className="field" readOnly value={url} aria-label="Einladungslink" onFocus={(e) => e.target.select()} />
          <button className="btn primary wide" onClick={send}>Link verschicken</button>
          <p className="small muted">
            Gültig bis {dateText(link.expires_at)}. Wer den Link hat, kann beitreten.{" "}
            <button className="text-btn" disabled={busy} onClick={() => run(async () => {
              const { error } = await supabase.from("share_links").delete().eq("token", link.token);
              if (error) throw error;
              setLink(null);
              toast("Link deaktiviert");
            })}>Link deaktivieren</button>
          </p>
        </div>
      )}
      <ErrorNote>{error}</ErrorNote>
      {current.length > 0 && (
        <>
          <h3>Hat Zugriff</h3>
          <ul className="rows">
            {current.map((id) => (
              <li key={id}>
                <span>{people[id] ?? "Unbekannt"}</span>
                <button className="text-btn" disabled={busy} onClick={() => remove(id)}>Entfernen</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Sheet>
  );
}
