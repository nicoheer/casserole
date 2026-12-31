import { type FormEvent, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { BookCover } from "../components/BookCover.tsx";
import { IconEdit, IconFile, IconPlus, IconShare, IconTrash } from "../components/Icons.tsx";
import { PdfSheet } from "../components/PdfSheet.tsx";
import { ShareSheet } from "../components/ShareSheet.tsx";
import { Empty, ErrorNote, Sheet, toast, useAction } from "../components/ui.tsx";
import { useBookColor, useStore, useOpenBooks } from "../lib/store.tsx";
import { supabase } from "../lib/supabase.ts";
import type { Cookbook, Recipe } from "../lib/types.ts";
import { RecipeBrowser, ShoppingButton, usePicking } from "./Library.tsx";
import { BackButton } from "./RecipePage.tsx";

function NameSheet({ title, action, initial = "", onSave, onClose }: {
  title: string; action: string; initial?: string; onSave: (name: string) => Promise<void>; onClose: () => void;
}) {
  const { busy, error, run } = useAction();
  return (
    <Sheet title={title} onClose={onClose}>
      <form className="stack" onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const name = String(new FormData(e.currentTarget).get("name")).trim();
        if (name) void run(() => onSave(name));
      }}>
        <label>Name<input className="field" name="name" defaultValue={initial} maxLength={80} required autoFocus placeholder="Familie" /></label>
        <ErrorNote>{error}</ErrorNote>
        <button className="btn primary wide" disabled={busy}>{action}</button>
      </form>
    </Sheet>
  );
}

/** Rezepte an- und abwählen. Gilt erst mit «Übernehmen», «Zurück» lässt alles, wie es war. */
function AddSheet({ own, inside, note, onSave, onClose }: {
  own: Recipe[]; inside: ReadonlySet<string>; note: string | null; onSave: (changes: [id: string, on: boolean][]) => Promise<void>; onClose: () => void;
}) {
  const [before] = useState(inside);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(own.filter((r) => inside.has(r.id)).map((r) => r.id)));
  const { busy, error, run } = useAction();
  const changes = own.filter((r) => chosen.has(r.id) !== before.has(r.id)).map((r): [string, boolean] => [r.id, chosen.has(r.id)]);
  const added = changes.filter(([, on]) => on).length, removed = changes.length - added;
  const count = (n: number) => `${n} ${n === 1 ? "Rezept" : "Rezepte"}`;
  return (
    <Sheet title="Rezepte hineinlegen" onClose={() => !busy && onClose()}>
      {own.length ? (
        <ul className="rows">
          {[...own].sort((a, b) => a.title.localeCompare(b.title, "de-CH")).map((r) => (
            <li key={r.id}>
              <label className="check">
                <input type="checkbox" checked={chosen.has(r.id)} disabled={busy} onChange={() => setChosen((c) => {
                  const next = new Set(c);
                  if (!next.delete(r.id)) next.add(r.id);
                  return next;
                })} />
                <span>{r.title}</span>
              </label>
            </li>
          ))}
        </ul>
      ) : <p className="muted">Du hast noch keine eigenen Rezepte.</p>}
      {note && <p className="small muted">{note}</p>}
      <div className="sheet-actions">
        <ErrorNote>{error}</ErrorNote>
        <button className="btn" disabled={busy} onClick={onClose}>Zurück</button>
        <button className="btn primary" disabled={busy || !changes.length} onClick={() => void run(async () => {
          await onSave(changes);
          onClose();
          toast([added && `${count(added)} hineingelegt`, removed && `${count(removed)} herausgenommen`].filter(Boolean).join(", "));
        })}>{busy ? "Wird gespeichert" : "Übernehmen"}</button>
      </div>
    </Sheet>
  );
}

function useBook(book: Cookbook) {
  const { recipes, cookbookRecipes, members, people, me } = useStore();
  const ids = new Set(cookbookRecipes.filter((x) => x.cookbook_id === book.id).map((x) => x.recipe_id));
  const list = recipes.filter((r) => ids.has(r.id));
  const others = members.filter((m) => m.cookbook_id === book.id && m.user_id !== me).map((m) => people[m.user_id] ?? "Unbekannt");
  return { list, others };
}

function BookCard({ book }: { book: Cookbook }) {
  const { list, others } = useBook(book);
  const color = useBookColor()(book.id);
  return (
    <li>
      <Link to={`/kochbuch/${book.id}`} className="book">
        <BookCover color={color} />
        <span className="book-text">
          <span className="grid-title">{book.name}</span>
          <span className="grid-meta">
            <span>{list.length} {list.length === 1 ? "Rezept" : "Rezepte"}</span>
            {others.length > 0 && <span>mit {others.join(", ")}</span>}
          </span>
        </span>
      </Link>
    </li>
  );
}

export function Cookbooks() {
  const { cookbooks, refresh } = useStore();
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();
  return (
    <main className="page">
      <div className="page-head with-action">
        <h1>Kochbücher</h1>
        {cookbooks.length > 0 && <button className="btn" onClick={() => setCreating(true)}><IconPlus size={18} /> Neues Kochbuch</button>}
      </div>
      {cookbooks.length ? (
        <ul className="books">{[...cookbooks].sort((a, b) => a.name.localeCompare(b.name, "de-CH")).map((b) => <BookCard key={b.id} book={b} />)}</ul>
      ) : (
        <Empty title="Noch kein Kochbuch">
          <p>Lege zum Beispiel «Familie» an und lade andere ein. Alle sehen dann immer den aktuellen Stand.</p>
          <button className="btn primary" onClick={() => setCreating(true)}>Kochbuch anlegen</button>
        </Empty>
      )}
      {creating && (
        <NameSheet title="Neues Kochbuch" action="Kochbuch anlegen" onClose={() => setCreating(false)} onSave={async (name) => {
          const id = crypto.randomUUID();
          const { error } = await supabase.from("cookbooks").insert({ id, name });
          if (error) throw error;
          await refresh();
          navigate(`/kochbuch/${id}`);
        }} />
      )}
    </main>
  );
}

export function CookbookPage() {
  const { id } = useParams();
  const { cookbooks, ready } = useStore();
  const book = cookbooks.find((c) => c.id === id);
  if (book) return <Book book={book} />;
  return ready ? (
    <main className="page"><Empty title="Dieses Kochbuch ist nicht mehr da"><Link className="btn" to="/kochbuecher">Zu den Kochbüchern</Link></Empty></main>
  ) : <main className="page" aria-busy="true" />;
}

function Book({ book }: { book: Cookbook }) {
  const { me, people, refresh, recipes, setInCookbook, removeMember } = useStore();
  const { list, others } = useBook(book);
  const color = useBookColor()(book.id);
  const [sheet, setSheet] = useState<"share" | "name" | "delete" | "leave" | "add" | "pdf" | null>(null);
  const navigate = useNavigate();
  const { busy, error, run } = useAction();
  const mine = book.owner_id === me;
  const canAdd = useOpenBooks().some((c) => c.id === book.id);
  const own = recipes.filter((r) => r.owner_id === me);
  const close = () => setSheet(null);
  const picking = usePicking();

  return (
    <main className="page">
      {picking && <h1 className="pick-title">Was kochst du aus «{book.name}»?</h1>}
      {!picking && <><div className="bar">
        <BackButton to="/kochbuecher" />
        <span className="spacer" />
        {mine && <button className="icon-btn" onClick={() => setSheet("name")} aria-label="Umbenennen"><IconEdit /></button>}
        {mine && <button className="icon-btn" onClick={() => setSheet("delete")} aria-label="Kochbuch löschen"><IconTrash /></button>}
      </div>
      <div className="page-head">
        <div className="book-head">
          <BookCover color={color} />
          <div>
            <h1>{book.name}</h1>
            <p className="lead">
              {others.length ? `Gemeinsam mit ${others.join(", ")}.` : "Nur du siehst dieses Kochbuch."}
            </p>
          </div>
        </div>
        <div className="actions">
          {canAdd && <button className="btn" onClick={() => setSheet("add")}><IconPlus size={18} /> Rezepte hineinlegen</button>}
          {mine && <button className="btn" onClick={() => setSheet("share")}><IconShare size={18} /> Teilen</button>}
          {list.length > 0 && <button className="btn" onClick={() => setSheet("pdf")}><IconFile size={18} /> Als PDF</button>}
          {list.length > 0 && <ShoppingButton />}
          {!mine && <button className="text-btn" onClick={() => setSheet("leave")}>Kochbuch verlassen</button>}
        </div>
      </div></>}
      <RecipeBrowser recipes={list} empty={<Empty title="Noch leer">{canAdd && <p>Lege deine ersten Rezepte hinein.</p>}</Empty>} />

      {sheet === "pdf" && <PdfSheet recipes={list} name={book.name} color={color} onClose={close} />}
      {sheet === "share" && <ShareSheet target={{ kind: "cookbook", id: book.id, name: book.name }} onClose={close} />}
      {sheet === "name" && (
        <NameSheet title="Kochbuch umbenennen" action="Name speichern" initial={book.name} onClose={close} onSave={async (name) => {
          const { error } = await supabase.from("cookbooks").update({ name }).eq("id", book.id);
          if (error) throw error;
          await refresh();
          close();
        }} />
      )}
      {sheet === "add" && (
        <AddSheet own={own} inside={new Set(list.map((r) => r.id))} onClose={close}
          note={mine ? null : `Hier stehen nur deine eigenen Rezepte. ${people[book.owner_id] ?? "Die andere Person"} legt die eigenen selbst hinein.`}
          onSave={async (changes) => {
            for (const [id, on] of changes) await setInCookbook(book.id, id, on);
          }} />
      )}
      {sheet === "delete" && (
        <Sheet title="Kochbuch löschen?" onClose={close}>
          <p>«{book.name}» verschwindet für alle. Die Rezepte selbst bleiben bei den Personen, denen sie gehören.</p>
          <ErrorNote>{error}</ErrorNote>
          <button className="btn danger wide" disabled={busy} onClick={() => run(async () => {
            const { error } = await supabase.from("cookbooks").delete().eq("id", book.id);
            if (error) throw error;
            navigate("/kochbuecher", { replace: true });
            await refresh();
            toast("Kochbuch gelöscht");
          })}>Kochbuch löschen</button>
        </Sheet>
      )}
      {sheet === "leave" && (
        <Sheet title="Kochbuch verlassen?" onClose={close}>
          <p>Du siehst «{book.name}» danach nicht mehr. Deine eigenen Rezepte nimmst du mit, sie verschwinden aus dem Kochbuch.</p>
          <ErrorNote>{error}</ErrorNote>
          <button className="btn danger wide" disabled={busy} onClick={() => run(async () => {
            await removeMember(book.id, me);
            navigate("/kochbuecher", { replace: true });
            await refresh();
          })}>Kochbuch verlassen</button>
        </Sheet>
      )}
    </main>
  );
}
