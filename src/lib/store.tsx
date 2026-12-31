import type { Session } from "@supabase/supabase-js";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Backup } from "./backup.ts";
import { BOOK_COLORS, bookColors } from "./bookColors.ts";
import { forgetImages, localImage, removeImages, uploadImage } from "./images.ts";
import { toast } from "../components/ui.tsx";
import { guest, online } from "../lib/guest.ts";
import { outbox, type RecipeSave, type Waiting } from "./outbox.ts";
import { forgetPlan, syncPlan, usePlanState } from "./plan.ts";
import { isNetworkError, supabase } from "./supabase.ts";
import type {
  CollectionShare, Cookbook, CookbookMember, CookbookRecipe, Entry, Rating, Recipe, RecipeFields, RecipeShare,
} from "./types.ts";

type Data = {
  recipes: Recipe[];
  ratings: Rating[];
  entries: Entry[];
  opens: Record<string, string>;
  cookbooks: Cookbook[];
  members: CookbookMember[];
  cookbookRecipes: CookbookRecipe[];
  collectionShares: CollectionShare[];
  recipeShares: RecipeShare[];
  people: Record<string, string>;
};

const EMPTY: Data = {
  recipes: [], ratings: [], entries: [], opens: {}, cookbooks: [], members: [], cookbookRecipes: [],
  collectionShares: [], recipeShares: [], people: {},
};

/** Holt alle Zeilen, auch wenn die Schnittstelle nur 1000 aufs Mal liefert */
async function all<T>(table: string, columns: string, order: string[]): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += 1000) {
    let q = supabase.from(table).select(columns);
    for (const o of order) q = q.order(o);
    const { data, error } = await q.range(from, from + 999);
    if (error) throw error;
    rows.push(...(data as T[]));
    if (data.length < 1000) return rows;
  }
}

async function load(): Promise<Data> {
  const [recipes, ratings, opens, cookbooks, members, cookbookRecipes, collectionShares, recipeShares, people, entries] = await Promise.all([
    all<Recipe>("recipes", "*", ["id"]),
    all<Rating>("ratings", "recipe_id,user_id,value", ["recipe_id", "user_id"]),
    all<{ recipe_id: string; last_opened_at: string }>("recipe_opens", "recipe_id,last_opened_at", ["recipe_id"]),
    all<Cookbook>("cookbooks", "id,owner_id,name,created_at", ["id"]),
    all<CookbookMember>("cookbook_members", "cookbook_id,user_id,role", ["cookbook_id", "user_id"]),
    all<CookbookRecipe>("cookbook_recipes", "cookbook_id,recipe_id", ["cookbook_id", "recipe_id"]),
    all<CollectionShare>("collection_shares", "owner_id,member_id,can_edit", ["owner_id", "member_id"]),
    all<RecipeShare>("recipe_shares", "recipe_id,user_id,can_edit", ["recipe_id", "user_id"]),
    all<{ id: string; display_name: string }>("profiles", "id,display_name", ["id"]),
    all<Entry>("recipe_entries", "id,recipe_id,user_id,body,photos,created_at", ["id"]),
  ]);
  return {
    recipes, ratings, entries, cookbooks, members, cookbookRecipes, collectionShares, recipeShares,
    opens: Object.fromEntries(opens.map((o) => [o.recipe_id, o.last_opened_at])),
    people: Object.fromEntries(people.map((p) => [p.id, p.display_name])),
  };
}

// Letzter Stand auf dem Gerät: Die App ist sofort da und Rezepte bleiben ohne Empfang lesbar.
const SNAPSHOT = "casserole.snapshot";
function readSnapshot(userId: string): Data | null {
  try {
    const s = JSON.parse(localStorage.getItem(SNAPSHOT) ?? "null");
    return s?.userId === userId && s.v === 2 ? s.data : null;
  } catch {
    return null;
  }
}
function writeSnapshot(userId: string, data: Data) {
  try {
    localStorage.setItem(SNAPSHOT, JSON.stringify({ v: 2, userId, data }));
  } catch { /* voll oder gesperrt: dann eben ohne */ }
}
export function clearRecipes() {
  try {
    localStorage.removeItem(SNAPSHOT);
  } catch { /* egal */ }
  forgetImages();
}
export function clearDevice() {
  clearRecipes();
  forgetPlan();
}

export class ConflictError extends Error {}

const FIELDS: (keyof RecipeFields)[] = ["title", "description", "categories", "seasons", "vegetarian", "vegan", "servings", "servings_unit",
  "prep_minutes", "total_minutes", "ingredients", "steps", "notes", "source_type", "source_url", "source_name"];

const check = ({ error }: { error: unknown }) => {
  if (error) throw error;
};

/**
 * Speichert ein Rezept samt Bild. Lässt sich gefahrlos wiederholen, auch wenn der erste Versuch halb durchkam.
 * Das Bild geht zuerst hoch, danach ändert ein einziger Schritt das Rezept. Scheitert das Bild, ist noch nichts geändert.
 */
async function sendRecipe({ rid, isNew, fields, image, dropImage, basedOn, cookbookIds }: RecipeSave) {
  if (isNew) {
    const { error } = await supabase.from("recipes").insert({ id: rid, ...fields });
    if (error && error.code !== "23505") throw error; // 23505: war beim letzten Versuch schon angekommen
    if (image) check(await supabase.from("recipes").update({ image_path: await uploadImage(rid, image) }).eq("id", rid));
    if (cookbookIds.length) {
      check(await supabase.from("cookbook_recipes").upsert(cookbookIds.map((cookbook_id) => ({ cookbook_id, recipe_id: rid })), { ignoreDuplicates: true }));
    }
    return;
  }
  const before = await supabase.from("recipes").select("image_path,updated_at").eq("id", rid).maybeSingle();
  check(before);
  if (!before.data) throw new ConflictError("gone");
  const { source_type: _, ...changes } = fields;
  const path = image ? await uploadImage(rid, image) : null;
  let q = supabase.from("recipes").update({ ...changes, ...(path ? { image_path: path } : dropImage ? { image_path: null } : {}) }).eq("id", rid);
  if (basedOn) q = q.eq("updated_at", basedOn);
  const res = await q.select("id");
  if (res.error || !res.data.length) {
    if (path) await removeImages([path]);
    check(res);
    // Nochmals nachsehen: Die andere Änderung kann eben erst angekommen sein
    const now = await supabase.from("recipes").select("updated_at").eq("id", rid).maybeSingle();
    check(now);
    throw new ConflictError(basedOn && now.data && now.data.updated_at !== basedOn ? "changed" : "gone"); // sonst fehlt das Recht
  }
  if (before.data.image_path && (path || dropImage)) await removeImages([before.data.image_path]);
}

async function sendRating(me: string, recipe_id: string, value: number | null) {
  check(value
    ? await supabase.from("ratings").upsert({ recipe_id, user_id: me, value, updated_at: new Date().toISOString() })
    : await supabase.from("ratings").delete().eq("recipe_id", recipe_id).eq("user_id", me));
}

/** Überträgt, was ohne Empfang liegen blieb. Bricht ab, sobald die Verbindung wieder fehlt. */
async function sendWaiting(me: string) {
  if (!online() || !(await outbox.list(me)).length) return;
  const run = async () => {
    for (const w of await outbox.list(me)) {
      try {
        if (w.kind === "rating") await sendRating(me, w.recipeId, w.value);
        else {
          const title = `«${w.save.fields.title}»`;
          try {
            await sendRecipe(w.save);
          } catch (e) {
            if (!(e instanceof ConflictError)) throw e;
            if (e.message === "changed") {
              await sendRecipe({ ...w.save, basedOn: undefined });
              toast(`${title} hat inzwischen auch jemand anderes geändert. Jene Fassung steht unter «Frühere Fassungen».`);
            } else {
              await sendRecipe({ ...w.save, rid: crypto.randomUUID(), isNew: true, basedOn: undefined });
              toast(`${title} gibt es nicht mehr oder du darfst es nur noch ansehen. Deine Fassung ist jetzt ein eigenes Rezept.`);
            }
          }
        }
        // Kam während des Sendens eine neuere Änderung dazu, baut sie auf der eben gesendeten auf
        if (!(await outbox.done(w))) {
          const newer = (await outbox.list(me)).find((x) => x.key === w.key);
          if (newer?.kind === "recipe") await outbox.put({ ...newer, save: { ...newer.save, isNew: false, basedOn: undefined } });
        }
      } catch (e) {
        if (isNetworkError(e)) return;
        const code = (e as { code?: string }).code;
        // Bewertung zu einem gelöschten Rezept: gibt es nichts mehr zu tun
        if (w.kind === "rating" && (code === "42501" || code === "23503")) await outbox.done(w);
        else console.error("Wartende Änderung", e);
      }
    }
  };
  // Nur ein Fenster sendet
  if (navigator.locks) await navigator.locks.request("casserole-warten", run);
  else await run();
}

/** Legt die wartenden Änderungen über den letzten Stand, damit man sie sofort sieht */
export function withWaiting(data: Data, waiting: Waiting[], me: string): Data {
  if (!waiting.length) return data;
  const next = { ...data, recipes: [...data.recipes], ratings: [...data.ratings], cookbookRecipes: [...data.cookbookRecipes] };
  for (const w of waiting) {
    if (w.kind === "rating") {
      next.ratings = next.ratings.filter((x) => !(x.recipe_id === w.recipeId && x.user_id === me));
      if (w.value) next.ratings.push({ recipe_id: w.recipeId, user_id: me, value: w.value });
      continue;
    }
    const { rid, fields, isNew, image, dropImage, cookbookIds } = w.save;
    const image_path = image && localImage(`${rid}-${w.at}`, image);
    const i = next.recipes.findIndex((r) => r.id === rid);
    const at = new Date(w.at).toISOString();
    if (i >= 0) next.recipes[i] = { ...next.recipes[i], ...fields, ...(image_path || dropImage ? { image_path } : {}) };
    else if (isNew) {
      next.recipes.push({ id: rid, owner_id: me, image_path, created_at: at, updated_at: at, updated_by: me, ...fields });
      for (const cookbook_id of cookbookIds) {
        if (!next.cookbookRecipes.some((x) => x.cookbook_id === cookbook_id && x.recipe_id === rid)) next.cookbookRecipes.push({ cookbook_id, recipe_id: rid });
      }
    }
  }
  return next;
}

type Store = Data & {
  me: string;
  email: string;
  ready: boolean;
  offline: boolean;
  /** So viele Änderungen warten auf Empfang */
  waiting: number;
  refresh: () => Promise<void>;
  saveRecipe: (args: {
    id?: string; fields: RecipeFields; image?: Blob | null; removeImage?: boolean; basedOn?: string; cookbookIds?: string[];
  }) => Promise<string>;
  deleteRecipe: (r: Recipe) => Promise<void>;
  rate: (recipeId: string, value: number | null) => Promise<void>;
  saveEntry: (args: { recipeId: string; entry?: Entry; body: string | null; kept: string[]; added: Blob[] }) => Promise<void>;
  deleteEntry: (e: Entry) => Promise<void>;
  deleteAccount: () => Promise<void>;
  /** Legt an, was aus der Sicherung fehlt. Was noch da ist, bleibt unverändert. */
  restore: (b: Backup, image: (path: string) => Blob | null, onStep: (n: number) => void) => Promise<number>;
  markOpened: (recipeId: string) => Promise<void>;
  setInCookbook: (cookbookId: string, recipeId: string, on: boolean) => Promise<void>;
  removeMember: (cookbookId: string, userId: string) => Promise<void>;
};

const Ctx = createContext<Store | null>(null);
export const useStore = () => useContext(Ctx)!;

const TABLES = ["recipes", "ratings", "cookbooks", "cookbook_members", "cookbook_recipes", "collection_shares", "recipe_shares",
  "recipe_entries"];

export function StoreProvider({ session, children }: { session: Session; children: ReactNode }) {
  const me = session.user.id;
  const [data, setData] = useState<Data>(() => readSnapshot(me) ?? EMPTY);
  const [ready, setReady] = useState(() => readSnapshot(me) !== null);
  const [offline, setOffline] = useState(() => !online());
  const running = useRef<Promise<void> | null>(null);
  const again = useRef(false);

  const refresh = useCallback(async () => {
    if (!online()) {
      setOffline(true);
      return setReady(true);
    }
    // Nie zwei Abfragen gleichzeitig. Kommt währenddessen eine Änderung, danach nochmals laden.
    if (running.current) {
      again.current = true;
      return running.current;
    }
    running.current = (async () => {
      try {
        do {
          again.current = false;
          await sendWaiting(me);
          const next = await load();
          setData(next);
          writeSnapshot(me, next);
        } while (again.current);
        setOffline(false);
      } catch (e) {
        console.warn("Laden fehlgeschlagen", e);
        setOffline(true);
      } finally {
        running.current = null;
        setReady(true);
      }
    })();
    return running.current;
  }, [me]);

  // Live-Abgleich: Jede Änderung von anderen löst ein Nachladen aus.
  useEffect(() => {
    void refresh();
    void syncPlan(me);
    let debounce: ReturnType<typeof setTimeout> | undefined;
    let debouncePlan: ReturnType<typeof setTimeout> | undefined;
    const soonPlan = () => {
      clearTimeout(debouncePlan);
      debouncePlan = setTimeout(() => void syncPlan(me), 150);
    };
    const soon = () => {
      clearTimeout(debounce);
      debounce = setTimeout(() => void refresh(), 250);
      soonPlan();
    };
    let live = false;
    let channel = supabase.channel("casserole");
    for (const table of TABLES) channel = channel.on("postgres_changes", { event: "*", schema: "public", table }, soon);
    channel = channel.on("postgres_changes", { event: "*", schema: "public", table: "plans" }, soonPlan)
      // Wer dazukommt oder geht, ändert auch, welche Rezepte man sieht
      .on("postgres_changes", { event: "*", schema: "public", table: "plan_members" }, soon);
    channel.subscribe((status) => {
      const was = live;
      live = status === "SUBSCRIBED";
      if (live && !was) soon(); // was während der Unterbrechung geändert wurde
    });
    const onVisible = () => document.visibilityState === "visible" && soon();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", soon);
    const onOffline = () => !guest && setOffline(true);
    window.addEventListener("offline", onOffline);
    // Sicherheitsnetz, falls die Live-Verbindung nicht zustande kommt
    const poll = setInterval(() => !live && document.visibilityState === "visible" && soon(), 30000);
    return () => {
      clearTimeout(debounce);
      clearTimeout(debouncePlan);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", soon);
      window.removeEventListener("offline", onOffline);
      void supabase.removeChannel(channel);
    };
  }, [refresh, me]);

  // Hat jemand ein Rezept eingeplant, das wir noch nicht kennen, die Rezepte einmal nachladen.
  // Eines, das nicht mit uns geteilt ist, bleibt unbekannt. Danach also nicht weiter fragen.
  const waiting = outbox.use(me);
  const plan = usePlanState(me);
  const asked = useRef("");
  useEffect(() => {
    if (!ready) return;
    const known = new Set(data.recipes.map((r) => r.id));
    const unknown = [...new Set([...Object.values(plan.days).flat(), ...Object.keys(plan.recipes)])].filter((id) => !known.has(id)).sort().join();
    if (unknown && unknown !== asked.current) void refresh();
    asked.current = unknown;
  }, [plan, data.recipes, ready, refresh]);

  const actions = useMemo(() => {
    /** Ohne Empfang auf die Warteliste. Mehrere Änderungen am selben Rezept werden zu einer. */
    const later = async (save: RecipeSave) => {
      const key = `rezept ${save.rid}`;
      const prev = (await outbox.list(me)).find((w) => w.key === key);
      const old = prev?.kind === "recipe" ? prev.save : null;
      await outbox.put({
        key, userId: me, at: Math.max(Date.now(), (prev?.at ?? 0) + 1), kind: "recipe",
        save: !old ? save : {
          ...save, isNew: old.isNew, basedOn: old.basedOn, cookbookIds: old.cookbookIds,
          image: save.image ?? (save.dropImage ? null : old.image), dropImage: save.dropImage || (old.dropImage && !save.image),
        },
      });
      return !!old;
    };
    return {
      saveRecipe: async ({ id, fields, image, removeImage: drop, basedOn, cookbookIds }: Parameters<Store["saveRecipe"]>[0]) => {
        const rid = id ?? crypto.randomUUID();
        const save: RecipeSave = { rid, isNew: !id, fields, image: image ?? null, dropImage: !!drop && !image, basedOn, cookbookIds: cookbookIds ?? [] };
        // Wartet zu diesem Rezept schon etwas, zuerst dorthin. refresh() sendet es gleich.
        const queued = (await outbox.list(me)).some((w) => w.key === `rezept ${rid}`);
        if (queued) await later(save);
        else {
          try {
            if (!online()) throw new Error("failed to fetch"); // sonst versucht es supabase-js erst noch mehrmals
            await sendRecipe(save);
          } catch (e) {
            if (isNetworkError(e)) {
              await later(save).catch(() => {
                throw e; // keine Warteliste möglich
              });
              setOffline(!online());
              toast("Auf dem Gerät gespeichert. Wird übertragen, sobald du Empfang hast.");
              return rid;
            }
            // Ein halb gespeichertes neues Rezept würde beim zweiten Versuch doppelt erscheinen
            if (!id) await supabase.from("recipes").delete().eq("id", rid);
            throw e;
          }
        }
        await refresh();
        return rid;
      },
      deleteRecipe: async (r: Recipe) => {
        const photos = await supabase.from("recipe_entries").select("photos").eq("recipe_id", r.id);
        check(photos);
        await removeImages([...(r.image_path ? [r.image_path] : []), ...(photos.data ?? []).flatMap((e) => e.photos as string[])]);
        check(await supabase.from("recipes").delete().eq("id", r.id));
        await refresh();
      },
      rate: async (recipe_id: string, value: number | null) => {
        setData((d) => ({
          ...d,
          ratings: [
            ...d.ratings.filter((x) => !(x.recipe_id === recipe_id && x.user_id === me)),
            ...(value ? [{ recipe_id, user_id: me, value }] : []),
          ],
        }));
        const key = `sterne ${recipe_id}`;
        const wait = () => outbox.put({ key, userId: me, at: Date.now(), kind: "rating", recipeId: recipe_id, value });
        if ((await outbox.list(me)).some((w) => w.key === key || w.key === `rezept ${recipe_id}`)) {
          await wait();
          return void refresh();
        }
        try {
          if (!online()) return await wait();
          await sendRating(me, recipe_id, value);
        } catch (e) {
          if (isNetworkError(e)) return wait();
          await refresh();
          throw e;
        }
      },
      saveEntry: async ({ recipeId, entry, body, kept, added }: Parameters<Store["saveEntry"]>[0]) => {
        const fresh: string[] = [];
        try {
          for (const photo of added) fresh.push(await uploadImage(recipeId, photo));
          const photos = [...kept, ...fresh];
          if (entry) {
            const res = await supabase.from("recipe_entries").update({ body, photos, updated_at: new Date().toISOString() }).eq("id", entry.id).select("id");
            check(res);
            if (!res.data?.length) throw new Error("gone");
          } else check(await supabase.from("recipe_entries").insert({ recipe_id: recipeId, body, photos }));
        } catch (e) {
          await removeImages(fresh); // nichts liegen lassen, was zu keinem Eintrag gehört
          throw e;
        }
        if (entry) await removeImages(entry.photos.filter((p) => !kept.includes(p)));
        await refresh();
      },
      deleteEntry: async (e: Entry) => {
        await removeImages(e.photos);
        check(await supabase.from("recipe_entries").delete().eq("id", e.id));
        await refresh();
      },
      restore: async (b: Backup, image: (path: string) => Blob | null, onStep: (n: number) => void) => {
        const now = await load();
        const here = new Set(now.recipes.map((r) => r.id));
        const missing = b.recipes.filter((r) => !r.from && !here.has(r.id));
        // Kochbücher nach Nummer oder Name wiederfinden, sonst neu anlegen, aber nur, wenn etwas hineinkommt
        const bookIds = new Map<string, string>();
        for (const c of b.cookbooks) {
          if (!b.cookbookRecipes.some((x) => x.cookbook_id === c.id && missing.some((r) => r.id === x.recipe_id))) continue;
          let id = now.cookbooks.find((x) => x.owner_id === me && (x.id === c.id || x.name === c.name))?.id;
          if (!id) {
            id = crypto.randomUUID();
            check(await supabase.from("cookbooks").insert({ id, name: c.name }));
          }
          bookIds.set(c.id, id);
        }
        for (const [n, r] of missing.entries()) {
          onStep(n);
          const fields = Object.fromEntries(FIELDS.map((k) => [k, r[k] ?? (k === "categories" || k === "ingredients" || k === "steps" ? [] : null)])) as RecipeFields;
          try {
            await sendRecipe({
              rid: r.id, isNew: true, fields, image: r.image_path ? image(r.image_path) : null, dropImage: false,
              cookbookIds: b.cookbookRecipes.filter((x) => x.recipe_id === r.id).flatMap((x) => bookIds.get(x.cookbook_id) ?? []),
            });
            for (const e of b.entries.filter((e) => e.recipe_id === r.id && e.mine)) {
              const photos: string[] = [];
              for (const p of e.photos) {
                const blob = image(p);
                if (blob) photos.push(await uploadImage(r.id, blob));
              }
              if (e.body || photos.length) check(await supabase.from("recipe_entries").insert({ recipe_id: r.id, body: e.body, photos }));
            }
            const stars = b.ratings.find((x) => x.recipe_id === r.id);
            if (stars) await sendRating(me, r.id, stars.value);
          } catch (e) {
            // Nicht halb stehen lassen: Der nächste Versuch holt dieses Rezept ganz
            await supabase.from("recipes").delete().eq("id", r.id);
            await refresh();
            throw e;
          }
        }
        await refresh();
        return missing.length;
      },
      deleteAccount: async () => {
        // Bilder lassen sich nur löschen, solange es das Konto gibt
        const own = await supabase.from("recipes").select("id,image_path").eq("owner_id", me);
        check(own);
        const entries = await supabase.from("recipe_entries").select("recipe_id,user_id,photos");
        check(entries);
        const mine = new Set(own.data!.map((r) => r.id));
        await removeImages([
          ...own.data!.flatMap((r) => (r.image_path as string | null) ?? []),
          ...entries.data!.filter((e) => e.user_id === me || mine.has(e.recipe_id)).flatMap((e) => e.photos as string[]),
        ]);
        check(await supabase.rpc("delete_account"));
        await outbox.forget();
        await supabase.auth.signOut({ scope: "local" });
      },
      markOpened: async (recipe_id: string) => {
        const last_opened_at = new Date().toISOString();
        setData((d) => ({ ...d, opens: { ...d.opens, [recipe_id]: last_opened_at } }));
        await supabase.from("recipe_opens").upsert({ recipe_id, user_id: me, last_opened_at });
      },
      setInCookbook: async (cookbook_id: string, recipe_id: string, on: boolean) => {
        setData((d) => ({
          ...d,
          cookbookRecipes: [
            ...d.cookbookRecipes.filter((x) => !(x.cookbook_id === cookbook_id && x.recipe_id === recipe_id)),
            ...(on ? [{ cookbook_id, recipe_id }] : []),
          ],
        }));
        const res = on
          ? await supabase.from("cookbook_recipes").insert({ cookbook_id, recipe_id })
          : await supabase.from("cookbook_recipes").delete().eq("cookbook_id", cookbook_id).eq("recipe_id", recipe_id);
        if (res.error) {
          await refresh();
          throw res.error;
        }
      },
      removeMember: async (cookbook_id: string, user_id: string) => {
        // Wer geht, nimmt die eigenen Rezepte mit. Sonst blieben sie für die anderen offen.
        const content = await supabase.from("cookbook_recipes").select("recipe_id, recipes!inner(owner_id)")
          .eq("cookbook_id", cookbook_id).eq("recipes.owner_id", user_id);
        check(content);
        const ids = (content.data ?? []).map((x) => x.recipe_id);
        for (let i = 0; i < ids.length; i += 100) {
          check(await supabase.from("cookbook_recipes").delete().eq("cookbook_id", cookbook_id).in("recipe_id", ids.slice(i, i + 100)));
        }
        check(await supabase.from("cookbook_members").delete().eq("cookbook_id", cookbook_id).eq("user_id", user_id));
      },
    };
  }, [me, refresh]);

  const value = useMemo<Store>(
    () => ({ ...withWaiting(data, waiting, me), me, email: session.user.email ?? "", ready, offline, waiting: waiting.length, refresh, ...actions }),
    [data, waiting, me, session.user.email, ready, offline, refresh, actions],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// ---------------------------------------------------------------- Abgeleitetes

/** Kochbücher, in die ich Rezepte legen darf */
export function useOpenBooks(): Cookbook[] {
  const { me, cookbooks, members } = useStore();
  return useMemo(() => cookbooks.filter((c) => c.owner_id === me || members.some((m) => m.cookbook_id === c.id && m.user_id === me && m.role !== "viewer")), [me, cookbooks, members]);
}

/** Darf ich dieses Rezept bearbeiten? Gleich wie private.my_editable_recipe_ids() in der Datenbank. */
export function useCanEdit(): (r: Recipe) => boolean {
  const { me, collectionShares, recipeShares, members, cookbookRecipes } = useStore();
  return useMemo(() => {
    const owners = new Set(collectionShares.filter((s) => s.member_id === me && s.can_edit !== false).map((s) => s.owner_id));
    const books = new Set(members.filter((m) => m.user_id === me && m.role !== "viewer").map((m) => m.cookbook_id));
    const ids = new Set([
      ...recipeShares.filter((s) => s.user_id === me && s.can_edit !== false).map((s) => s.recipe_id),
      ...cookbookRecipes.filter((x) => books.has(x.cookbook_id)).map((x) => x.recipe_id),
    ]);
    return (r) => r.owner_id === me || owners.has(r.owner_id) || ids.has(r.id);
  }, [me, collectionShares, recipeShares, members, cookbookRecipes]);
}

export function useRatings(): Map<string, { mine: number | null; average: number | null; count: number }> {
  const { ratings, me } = useStore();
  return useMemo(() => {
    const map = new Map<string, { mine: number | null; average: number | null; count: number; sum: number }>();
    for (const r of ratings) {
      const e = map.get(r.recipe_id) ?? { mine: null, average: null, count: 0, sum: 0 };
      e.count++;
      e.sum += r.value;
      e.average = e.sum / e.count;
      if (r.user_id === me) e.mine = r.value;
      map.set(r.recipe_id, e);
    }
    return map;
  }, [ratings, me]);
}

export function useBookColor(): (id: string) => string {
  const { cookbooks } = useStore();
  const colors = useMemo(() => bookColors(cookbooks), [cookbooks]);
  return (id) => colors.get(id) ?? BOOK_COLORS[0];
}

/** Am längsten nicht geöffnet zuerst. Nie geöffnete zählen ab dem Tag, an dem sie dazukamen. */
export const byLongestUnopened = (opens: Record<string, string>) => (a: Recipe, b: Recipe) =>
  (Date.parse(opens[a.id] ?? a.created_at) - Date.parse(opens[b.id] ?? b.created_at)) || a.id.localeCompare(b.id);
