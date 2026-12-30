import type { Session } from "@supabase/supabase-js";
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { BOOK_COLORS, bookColors } from "./bookColors.ts";
import { forgetImages, removeImages, uploadImage } from "./images.ts";
import { forgetPlan, syncPlan, usePlanState } from "./plan.ts";
import { supabase } from "./supabase.ts";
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
    all<CollectionShare>("collection_shares", "owner_id,member_id", ["owner_id", "member_id"]),
    all<RecipeShare>("recipe_shares", "recipe_id,user_id", ["recipe_id", "user_id"]),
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
export function clearDevice() {
  try {
    localStorage.removeItem(SNAPSHOT);
  } catch { /* egal */ }
  forgetImages();
  forgetPlan();
}

export class ConflictError extends Error {}

type Store = Data & {
  me: string;
  email: string;
  ready: boolean;
  offline: boolean;
  refresh: () => Promise<void>;
  saveRecipe: (args: {
    id?: string; fields: RecipeFields; image?: Blob | null; removeImage?: boolean; basedOn?: string; cookbookIds?: string[];
  }) => Promise<string>;
  deleteRecipe: (r: Recipe) => Promise<void>;
  rate: (recipeId: string, value: number | null) => Promise<void>;
  saveEntry: (args: { recipeId: string; entry?: Entry; body: string | null; kept: string[]; added: Blob[] }) => Promise<void>;
  deleteEntry: (e: Entry) => Promise<void>;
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
  const [offline, setOffline] = useState(() => !navigator.onLine);
  const running = useRef<Promise<void> | null>(null);
  const again = useRef(false);

  const refresh = useCallback(async () => {
    // Nie zwei Abfragen gleichzeitig. Kommt währenddessen eine Änderung, danach nochmals laden.
    if (running.current) {
      again.current = true;
      return running.current;
    }
    running.current = (async () => {
      try {
        do {
          again.current = false;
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
    const onOffline = () => setOffline(true);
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
    const check = ({ error }: { error: unknown }) => {
      if (error) throw error;
    };
    return {
      saveRecipe: async ({ id, fields, image, removeImage: drop, basedOn, cookbookIds }: Parameters<Store["saveRecipe"]>[0]) => {
        const isNew = !id;
        const rid = id ?? crypto.randomUUID();
        let oldImage: string | null = null;
        if (isNew) {
          check(await supabase.from("recipes").insert({ id: rid, ...fields }));
        } else {
          const { source_type: _, ...changes } = fields;
          let q = supabase.from("recipes").update({ ...changes, ...(drop && !image ? { image_path: null } : {}) }).eq("id", rid);
          if (basedOn) q = q.eq("updated_at", basedOn);
          const before = await supabase.from("recipes").select("image_path").eq("id", rid).maybeSingle();
          check(before);
          const res = await q.select("id");
          check(res);
          if (!res.data?.length) throw new ConflictError(before.data ? "changed" : "gone");
          oldImage = before.data?.image_path ?? null;
        }
        try {
          if (image) {
            const path = await uploadImage(rid, image);
            check(await supabase.from("recipes").update({ image_path: path }).eq("id", rid));
          }
          if (oldImage && (image || drop)) await removeImages([oldImage]);
          if (isNew && cookbookIds?.length) {
            check(await supabase.from("cookbook_recipes").insert(cookbookIds.map((cookbook_id) => ({ cookbook_id, recipe_id: rid }))));
          }
        } catch (e) {
          // Ein halb gespeichertes neues Rezept würde beim zweiten Versuch doppelt erscheinen
          if (isNew) await supabase.from("recipes").delete().eq("id", rid);
          throw e;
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
        const res = value
          ? await supabase.from("ratings").upsert({ recipe_id, user_id: me, value, updated_at: new Date().toISOString() })
          : await supabase.from("ratings").delete().eq("recipe_id", recipe_id).eq("user_id", me);
        if (res.error) {
          await refresh();
          throw res.error;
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
    () => ({ ...data, me, email: session.user.email ?? "", ready, offline, refresh, ...actions }),
    [data, me, session.user.email, ready, offline, refresh, actions],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// ---------------------------------------------------------------- Abgeleitetes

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
