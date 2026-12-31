import type { SupabaseClient } from "@supabase/supabase-js";
import type { Backup } from "./backup.ts";
import { applyOps, EMPTY_PLAN, type Op, type ServerPlan } from "./planState.ts";
import type { CookbookRecipe, Entry, Rating, Recipe } from "./types.ts";

/**
 * Ersetzt Supabase, wenn jemand Casserole ohne Konto braucht: dieselben Aufrufe, aber alles bleibt in IndexedDB.
 * Nachgebaut ist nur, was die App verwendet. Teilen und Import gibt es hier nicht.
 */
// biome-ignore lint: Zeilen verschiedener Tabellen
type Row = Record<string, any>;
type Tables = Record<string, Row[]>;
type Content = { tables: Tables; plan: ServerPlan; next: number };

const ME = "00000000-0000-4000-8000-000000000001";
const KEYS: Record<string, string[]> = {
  recipes: ["id"], ratings: ["recipe_id", "user_id"], recipe_opens: ["recipe_id", "user_id"], recipe_entries: ["id"], recipe_versions: ["id"],
  cookbooks: ["id"], cookbook_members: ["cookbook_id", "user_id"], cookbook_recipes: ["cookbook_id", "recipe_id"], profiles: ["id"],
};
const VERSIONED = ["title", "description", "categories", "seasons", "vegetarian", "vegan", "servings", "servings_unit", "prep_minutes",
  "total_minutes", "ingredients", "steps", "notes", "source_url", "source_name"];

const empty = (): Content => ({
  tables: { profiles: [{ id: ME, display_name: "mir" }] },
  plan: { ...EMPTY_PLAN, id: ME, owner: ME, members: [{ id: ME, name: "Du" }] },
  next: 1,
});

// ---------------------------------------------------------------- Speicher

const NAME = "casserole-lokal";
const open = () => new Promise<IDBDatabase>((ok, fail) => {
  const req = indexedDB.open(NAME, 1);
  req.onupgradeneeded = () => {
    req.result.createObjectStore("inhalt");
    req.result.createObjectStore("bilder");
  };
  req.onsuccess = () => ok(req.result);
  req.onerror = () => fail(req.error);
});

async function store<T>(name: "inhalt" | "bilder", mode: IDBTransactionMode, job: (s: IDBObjectStore, done: (v: T) => void) => void): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((ok, fail) => {
      const tx = db.transaction(name, mode);
      let out: T;
      tx.oncomplete = () => ok(out);
      tx.onerror = tx.onabort = () => fail(tx.error ?? new Error("local_storage"));
      job(tx.objectStore(name), (v) => {
        out = v;
      });
    });
  } finally {
    db.close();
  }
}

/** Lesen und Schreiben in einem Zug, damit sich zwei offene Fenster nicht überschreiben */
const content = <T>(write: boolean, fn: (c: Content) => T) => store<T>("inhalt", write ? "readwrite" : "readonly", (s, done) => {
  const req = s.get("alles");
  req.onsuccess = () => {
    const c = (req.result as Content | undefined) ?? empty();
    done(fn(c));
    if (write) s.put(c, "alles");
  };
});
const file = (path: string) => store<Blob | undefined>("bilder", "readonly", (s, done) => {
  const req = s.get(path);
  req.onsuccess = () => done(req.result as Blob | undefined);
});

// ---------------------------------------------------------------- Tabellen

type Filter = (r: Row) => boolean;
type Answer = { data: Row[] | Row | null; error: { code: string; message: string } | null; status: number };

class Query implements PromiseLike<Answer> {
  private filters: Filter[] = [];
  private sort: { by: string; up: boolean }[] = [];
  private part: [number, number] = [0, Infinity];
  private one = false;
  private kind: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  private values: Row[] = [];
  private keep = false;
  private table: string;
  constructor(table: string) {
    this.table = table;
  }

  select(_columns?: string) { return this; }
  eq(k: string, v: unknown) { this.filters.push((r) => r[k] === v); return this; }
  in(k: string, v: unknown[]) { this.filters.push((r) => v.includes(r[k])); return this; }
  gt(k: string, v: string) { this.filters.push((r) => r[k] > v); return this; }
  order(by: string, o?: { ascending?: boolean }) { this.sort.push({ by, up: o?.ascending !== false }); return this; }
  range(from: number, to: number) { this.part = [from, to + 1]; return this; }
  limit(n: number) { this.part = [0, n]; return this; }
  single() { this.one = true; return this; }
  maybeSingle() { this.one = true; return this; }
  insert(v: Row | Row[]) { return this.write("insert", v); }
  upsert(v: Row | Row[], o?: { ignoreDuplicates?: boolean }) { this.keep = !!o?.ignoreDuplicates; return this.write("upsert", v); }
  update(v: Row) { return this.write("update", v); }
  delete() { return this.write("delete", []); }
  private write(kind: typeof this.kind, v: Row | Row[]) {
    this.kind = kind;
    this.values = Array.isArray(v) ? v : [v];
    return this;
  }

  then<A = Answer, B = never>(ok?: ((v: Answer) => A | PromiseLike<A>) | null, fail?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return content(this.kind !== "select", (c) => this.run(c)).then(ok, fail);
  }

  private run(c: Content): Answer {
    const rows = (c.tables[this.table] ??= []);
    const keys = KEYS[this.table] ?? ["id"];
    const hit = (r: Row) => this.filters.every((f) => f(r));
    const now = new Date().toISOString();
    let out: Row[] = [];
    if (this.kind === "select") out = rows.filter(hit);
    if (this.kind === "insert" || this.kind === "upsert") {
      for (const v of this.values) {
        const row = { ...defaults(this.table, now), ...v };
        const at = rows.findIndex((r) => keys.every((k) => r[k] === row[k]));
        if (at < 0) {
          rows.push(row);
          if (this.table === "cookbooks") (c.tables.cookbook_members ??= []).push({ cookbook_id: row.id, user_id: ME, role: "owner" });
        } else if (this.kind === "insert") return { data: null, error: { code: "23505", message: "duplicate" }, status: 409 };
        else if (!this.keep) rows[at] = { ...rows[at], ...v };
        out.push(rows[at < 0 ? rows.length - 1 : at]);
      }
    }
    if (this.kind === "update") {
      for (const [i, r] of rows.entries()) {
        if (!hit(r)) continue;
        rows[i] = { ...r, ...this.values[0], ...(this.table === "recipes" ? { updated_at: now, updated_by: ME } : {}) };
        if (this.table === "recipes") keepVersion(c, r, rows[i]);
        out.push(rows[i]);
      }
    }
    if (this.kind === "delete") {
      out = rows.filter(hit);
      c.tables[this.table] = rows.filter((r) => !hit(r));
      if (this.table === "recipes") for (const r of out) forgetRecipe(c, r.id);
      if (this.table === "cookbooks") for (const t of ["cookbook_members", "cookbook_recipes"]) c.tables[t] = (c.tables[t] ?? []).filter((x) => !out.some((r) => r.id === x.cookbook_id));
    }
    for (const { by, up } of [...this.sort].reverse()) out = [...out].sort((a, b) => (a[by] < b[by] ? -1 : a[by] > b[by] ? 1 : 0) * (up ? 1 : -1));
    out = structuredClone(out.slice(...this.part));
    return { data: this.one ? out[0] ?? null : out, error: null, status: 200 };
  }
}

const defaults = (table: string, now: string): Row => ({
  recipes: { owner_id: ME, image_path: null, created_at: now, updated_at: now, updated_by: ME },
  recipe_entries: { id: crypto.randomUUID(), user_id: ME, body: null, photos: [], created_at: now },
  cookbooks: { owner_id: ME, created_at: now },
}[table] ?? {});

function keepVersion(c: Content, before: Row, after: Row) {
  const pick = (r: Row) => Object.fromEntries(VERSIONED.map((k) => [k, r[k] ?? null]));
  if (JSON.stringify(pick(before)) === JSON.stringify(pick(after))) return;
  const all = [...(c.tables.recipe_versions ?? []), { id: c.next++, recipe_id: before.id, saved_by: ME, saved_at: before.updated_at, data: pick(before) }];
  const mine = all.filter((v) => v.recipe_id === before.id).slice(-20);
  c.tables.recipe_versions = [...all.filter((v) => v.recipe_id !== before.id), ...mine];
}

function forgetRecipe(c: Content, id: string) {
  for (const t of ["ratings", "recipe_opens", "recipe_entries", "recipe_versions", "cookbook_recipes"]) {
    c.tables[t] = (c.tables[t] ?? []).filter((r) => r.recipe_id !== id);
  }
  const menus = Object.keys(c.plan.days).map((day): Op => ({ k: "menu", id: `${day} ${id}`, v: null }));
  c.plan = applyOps(c.plan, [...menus, { k: "recipe", id, v: null }]);
}

// ---------------------------------------------------------------- Was die App von Supabase kennt

const session = { access_token: "", user: { id: ME, email: "" } };
const channel = {
  on: () => channel,
  subscribe: (tell?: (status: string) => void) => {
    tell?.("SUBSCRIBED");
    return channel;
  },
};
/** Zwei offene Fenster bleiben beieinander */
const others = "BroadcastChannel" in globalThis ? new BroadcastChannel(NAME) : null;

const backend = {
  from: (table: string) => new Query(table),
  rpc: async (name: string, args?: { p_ops?: Op[] }) => {
    if (name !== "my_plan" && name !== "change_plan") return { data: null, error: null, status: 200 };
    const plan = await content(name === "change_plan", (c) => (c.plan = applyOps(c.plan, args?.p_ops ?? [])));
    if (name === "change_plan") others?.postMessage(1);
    return { data: { ...plan, menus: plan.days, week: plan.week ?? null }, error: null, status: 200 };
  },
  auth: {
    getSession: async () => ({ data: { session }, error: null }),
    onAuthStateChange: (tell: (event: string, s: typeof session) => void) => {
      setTimeout(() => tell("INITIAL_SESSION", session));
      return { data: { subscription: { unsubscribe: () => {} } } };
    },
  },
  channel: () => channel,
  removeChannel: async () => "ok",
  storage: {
    from: () => ({
      upload: async (path: string, blob: Blob) => {
        await store<void>("bilder", "readwrite", (s) => void s.put(blob, path));
        return { data: { path }, error: null };
      },
      download: async (path: string) => {
        const data = await file(path);
        return data ? { data, error: null } : { data: null, error: new Error("not_found") };
      },
      remove: async (paths: string[]) => {
        await store<void>("bilder", "readwrite", (s) => paths.forEach((p) => s.delete(p)));
        return { data: [], error: null };
      },
      createSignedUrls: async (paths: string[]) => ({
        data: await Promise.all(paths.map(async (path) => {
          const blob = await file(path);
          return { path, signedUrl: blob ? URL.createObjectURL(blob) : null };
        })),
        error: null,
      }),
    }),
  },
};
export const localBackend = (): SupabaseClient => {
  if (others) others.onmessage = () => document.dispatchEvent(new Event("visibilitychange"));
  return backend as unknown as SupabaseClient;
};

// ---------------------------------------------------------------- Ins Konto übernehmen

/** Hat jemand vor der Anmeldung ohne Konto Rezepte erfasst? */
export const localCount = () => content(false, (c) => (c.tables.recipes ?? []).length).catch(() => 0);

export async function readLocal(): Promise<{ backup: Backup; image: (path: string) => Blob | null; plan: ServerPlan }> {
  const c = await content(false, (x) => x);
  const t = c.tables;
  const paths = [...(t.recipes ?? []).flatMap((r) => r.image_path ?? []), ...(t.recipe_entries ?? []).flatMap((e) => e.photos as string[])];
  const files = new Map(await Promise.all(paths.map(async (p) => [p, await file(p)] as const)));
  return {
    backup: {
      app: "casserole", version: 1, created: new Date().toISOString(),
      recipes: (t.recipes ?? []) as Recipe[], entries: (t.recipe_entries ?? []).map((e) => ({ ...(e as Entry), by: "", mine: true })),
      ratings: (t.ratings ?? []) as Rating[], cookbooks: (t.cookbooks ?? []) as { id: string; name: string }[],
      cookbookRecipes: (t.cookbook_recipes ?? []) as CookbookRecipe[],
    },
    image: (p) => files.get(p) ?? null,
    plan: c.plan,
  };
}

export async function wipeLocal() {
  await store<void>("inhalt", "readwrite", (s) => void s.clear());
  await store<void>("bilder", "readwrite", (s) => void s.clear());
}
