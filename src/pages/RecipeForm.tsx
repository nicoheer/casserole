import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { Link, useBlocker, useNavigate, useParams } from "react-router";
import { CropSheet } from "../components/CropSheet.tsx";
import { IconCamera, IconClose, IconCrop, IconImages } from "../components/Icons.tsx";
import { CameraButton } from "../components/PhotoPicker.tsx";
import { RecipeImage } from "../components/RecipeImage.tsx";
import { Empty, ErrorNote, Sheet, toast } from "../components/ui.tsx";
import { CATEGORIES, COURSES } from "../lib/categories.ts";
import { minutesText, parseMinutes } from "../lib/format.ts";
import { downloadImage, isCropped, useObjectUrl } from "../lib/images.ts";
import { leaveApp } from "../lib/closing.ts";
import { online } from "../lib/guest.ts";
import { getHandover, importError, setHandover } from "../lib/importer.ts";
import { ingredientsToText, parseIngredients, parseNumber } from "../lib/ingredients.ts";
import { recipeSeasons, SEASONS, seasonsText } from "../lib/seasons.ts";
import { ConflictError, useBookColor, useCanEdit, useOpenBooks, useStore } from "../lib/store.tsx";
import { errorText } from "../lib/supabase.ts";
import type { Recipe, RecipeFields } from "../lib/types.ts";
import { detectVegan, detectVegetarian } from "../lib/vegetarian.ts";

/** Auf dem Handy ist das Formular in Reiter geteilt, damit alles ohne Scrollen Platz hat. Auf breiten Bildschirmen steht alles untereinander. */
const TABS = [["facts", "Angaben"], ["ingredients", "Zutaten"], ["steps", "Zubereitung"], ["more", "Mehr"]] as const;
type Tab = typeof TABS[number][0];
/** Form der Rezeptfotos in der App, siehe .photo in styles.css */
const PHOTO_RATIO = 4 / 3;

/** Textfeld, das auf breiten Bildschirmen mit dem Inhalt wächst. In den Reitern gibt die Seite die Höhe vor. */
function Area({ value, onChange, rows, ...rest }: { value: string; onChange: (v: string) => void; rows: number; id: string; placeholder?: string; maxLength?: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const t = ref.current!;
    const y = window.scrollY;
    t.style.height = "auto";
    if (!t.scrollHeight) return; // im verdeckten Reiter
    t.style.height = `${t.scrollHeight + 2}px`;
    window.scrollTo(0, y);
  }, [value]);
  return <textarea ref={ref} className="field" rows={rows} value={value} onChange={(e) => onChange(e.target.value)} {...rest} />;
}

const Field = ({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) => (
  <div className="form-field">
    <label htmlFor={id}>{label}</label>
    {children}
    {hint && <p className="small muted">{hint}</p>}
  </div>
);

export const BLANK: RecipeFields = {
  title: "", description: null, categories: [], seasons: null, vegetarian: null, vegan: null, servings: 4, servings_unit: "Personen", prep_minutes: null, total_minutes: null,
  ingredients: [], steps: [], notes: null, source_type: "manual", source_url: null, source_name: null,
};

export function NewRecipe() {
  const [draft] = useState(getHandover);
  return <Form initial={draft?.fields ?? BLANK} initialImage={draft?.image ?? null} shared={draft?.shared} />;
}

export function EditRecipe() {
  const { id } = useParams();
  const { recipes, ready } = useStore();
  const canEdit = useCanEdit();
  // Der Stand beim Öffnen. Änderungen von anderen sollen das Formular nicht überschreiben.
  const [recipe, setRecipe] = useState<Recipe | undefined>(() => recipes.find((r) => r.id === id));
  const latest = recipes.find((r) => r.id === id);
  useEffect(() => {
    if (!recipe && latest) setRecipe(latest);
  }, [recipe, latest]);
  if (recipe && !canEdit(recipe)) {
    return (
      <main className="page"><Empty title="Dieses Rezept kannst du nur ansehen"><p>Bitte die Person, der es gehört, um das Recht zum Bearbeiten.</p><Link className="btn" to={`/rezept/${recipe.id}`}>Zum Rezept</Link></Empty></main>
    );
  }
  if (recipe) return <Form key={recipe.updated_at} initial={recipe} existing={recipe} onReload={() => setRecipe(latest)} />;
  return ready ? (
    <main className="page"><Empty title="Dieses Rezept ist nicht mehr da"><Link className="btn" to="/">Zu allen Rezepten</Link></Empty></main>
  ) : <main className="page" aria-busy="true" />;
}

function Form({ initial, initialImage = null, shared, existing, onReload }: {
  initial: RecipeFields; initialImage?: Blob | null; shared?: boolean; existing?: Recipe; onReload?: () => void;
}) {
  const { saveRecipe, people, recipes } = useStore();
  const cookbooks = useOpenBooks();
  const bookColor = useBookColor();
  const navigate = useNavigate();
  const imported = !existing && initial.source_type !== "manual";
  const [title, setTitle] = useState(initial.title);
  const [description, setDescription] = useState(initial.description ?? "");
  const [categories, setCategories] = useState(initial.categories);
  const [seasons, setSeasons] = useState(initial.seasons ?? null);
  const [vegetarian, setVegetarian] = useState(initial.vegetarian ?? null);
  const [vegan, setVegan] = useState(initial.vegan ?? null);
  const [servings, setServings] = useState(initial.servings ? String(initial.servings) : "");
  const [unit, setUnit] = useState(initial.servings_unit ?? "Personen");
  const [prep, setPrep] = useState(initial.prep_minutes ? minutesText(initial.prep_minutes) : "");
  const [total, setTotal] = useState(initial.total_minutes ? minutesText(initial.total_minutes) : "");
  const [ingredients, setIngredients] = useState(() => ingredientsToText(initial.ingredients));
  const [steps, setSteps] = useState(initial.steps.join("\n"));
  const [notes, setNotes] = useState(initial.notes ?? "");
  const [sourceName, setSourceName] = useState(initial.source_name ?? "");
  const [sourceUrl, setSourceUrl] = useState(initial.source_url ?? "");
  const [image, setImage] = useState<Blob | null>(initialImage);
  const [dropImage, setDropImage] = useState(false);
  const [books, setBooks] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(imported ? "ingredients" : "facts");
  const [choosing, setChoosing] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [cropping, setCropping] = useState<Blob | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  /** Ein neues Foto kommt gleich in den Ausschnitt. Wer dort abbricht, behält es, wie es ist. */
  const take = (f?: File) => {
    setChoosing(false);
    if (!f) return;
    setImage(f);
    if (!isCropped(f)) setCropping(f);
  };
  const preview = useObjectUrl(image);

  const auto = useMemo(() => recipeSeasons({ title, ingredients: parseIngredients(ingredients) }), [title, ingredients]);

  const veg = useMemo(() => {
    const r = { title, ingredients: parseIngredients(ingredients) };
    return { ...detectVegetarian(r), vegan: detectVegan(r) };
  }, [title, ingredients]);
  // Eine Wahl für beides: Vegan ist immer auch vegetarisch
  const diet = vegan ? "vegan" : vegetarian === null ? "auto" : vegetarian ? "veg" : "nein";
  const setDiet = (d: typeof diet) => {
    setVegetarian(d === "auto" ? null : d !== "nein");
    setVegan(d === "auto" ? null : d === "vegan");
  };
  // Früher gab es mehr Kategorien. Was schon gewählt ist, bleibt sichtbar und abwählbar.
  const choices = CATEGORIES.filter((c) => COURSES.includes(c) || initial.categories.includes(c.id));

  // Ungespeichertes nicht versehentlich verlieren
  const snapshot = JSON.stringify([title, description, categories, seasons, vegetarian, vegan, servings, unit, prep, total, ingredients, steps, notes, sourceName, sourceUrl, dropImage, books]);
  const first = useRef(snapshot);
  const saved = useRef(false);
  const dirty = imported || snapshot !== first.current || image !== initialImage;
  const blocker = useBlocker(({ currentLocation, nextLocation }) =>
    dirty && !saved.current && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => !saved.current && e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const save = async (force = false) => {
    setError(null);
    const prepMin = parseMinutes(prep);
    const totalMin = parseMinutes(total);
    const count = servings.trim() ? parseNumber(servings) : null;
    const wrong = (text: string, at?: Tab) => {
      setError(text);
      if (at) setTab(at);
    };
    if (!title.trim()) return wrong("Gib dem Rezept einen Namen.");
    if (servings.trim() && !count) return wrong("Schreibe die Menge als Zahl, zum Beispiel 4.", "ingredients");
    if ((prep.trim() && prepMin === null) || (total.trim() && totalMin === null)) return wrong("Schreibe die Zeit zum Beispiel als 45 Min. oder 1 Std. 30 Min.", "steps");
    if (sourceUrl.trim() && !/^https?:\/\/\S+$/i.test(sourceUrl.trim())) return wrong("Der Link zur Quelle muss mit https:// beginnen.", "more");
    const t = (s: string) => s.trim() || null;
    const fields: RecipeFields = {
      title: title.trim(), description: t(description), categories, seasons, vegetarian, vegan,
      servings: count, servings_unit: count ? t(unit) : null, prep_minutes: prepMin, total_minutes: totalMin,
      ingredients: parseIngredients(ingredients),
      steps: steps.split("\n").map((s) => s.trim().replace(/^\d{1,2}[.)]\s+/, "")).filter(Boolean),
      notes: t(notes), source_type: initial.source_type, source_url: t(sourceUrl), source_name: t(sourceName),
    };
    setBusy(true);
    try {
      const id = await saveRecipe({
        id: existing?.id, fields, image: image !== initialImage || !existing ? image : null,
        removeImage: dropImage, basedOn: force ? undefined : existing?.updated_at, cookbookIds: books,
      });
      saved.current = true;
      setHandover(null);
      navigate(`/rezept/${id}`, { replace: true });
      if (shared) leaveApp(online() ? "In Casserole gespeichert" : "In Casserole gespeichert, wird bei Empfang übertragen");
    } catch (e) {
      if (e instanceof ConflictError) {
        if (e.message === "gone") setError("Dieses Rezept wurde inzwischen gelöscht oder nicht mehr mit dir geteilt.");
        else setConflict(true);
      } else setError((e as Error)?.message === "image_unreadable" ? importError(e) : errorText(e));
    } finally {
      setBusy(false);
    }
  };

  const latest = existing && recipes.find((r) => r.id === existing.id);
  const showExisting = existing?.image_path && !dropImage && !image;
  const hasImage = !!(preview || showExisting);
  const panel = (id: Tab) => ({ id: `panel-${id}`, className: `form-panel${tab === id ? " on" : ""}`, role: "tabpanel", "aria-labelledby": `tab-${id}` });

  return (
    <main className="page narrow form-page">
      <form className="form" noValidate onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}>
        <header className="form-head">
          <button type="button" className="icon-btn" onClick={() => navigate(-1)} disabled={busy} aria-label="Abbrechen"><IconClose /></button>
          <div>
            <h1>{existing ? "Rezept bearbeiten" : imported ? "Stimmt alles?" : "Neues Rezept"}</h1>
            {imported && <p className="small muted">Prüfe vor allem die Mengen.</p>}
          </div>
          <button className="btn primary" disabled={busy} aria-label="Rezept speichern">{busy ? "Speichert" : "Speichern"}</button>
        </header>
        <ErrorNote>{error}</ErrorNote>

        <div className="form-name">
          <button type="button" className="form-pot" onClick={() => setChoosing(true)} aria-label={hasImage ? "Bild ändern" : "Bild hinzufügen"}>
            <RecipeImage categories={categories} url={preview} path={showExisting ? existing.image_path : null} />
            <span className="form-pot-icon"><IconCamera size={16} /></span>
          </button>
          <Field id="title" label="Name">
            <input id="title" className="field field-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200}
              autoFocus={!title && matchMedia("(hover: hover)").matches} />
          </Field>
          <input ref={picker} type="file" accept="image/*" hidden data-way="image" onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            take(f);
          }} />
        </div>

        <div className="form-tabs" role="tablist" aria-label="Teile des Rezepts">
          {TABS.map(([id, label]) => (
            <button key={id} type="button" role="tab" id={`tab-${id}`} aria-controls={`panel-${id}`} aria-selected={tab === id} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>

        <div {...panel("facts")}>
          <fieldset className="form-field">
            <legend>Kategorie</legend>
            <div className="chips">
              {choices.map((c) => (
                <button type="button" key={c.id} className="chip" aria-pressed={categories.includes(c.id)} style={{ "--c": c.color } as React.CSSProperties}
                  onClick={() => setCategories((l) => (l.includes(c.id) ? l.filter((x) => x !== c.id) : [...l, c.id]))}>{c.label}</button>
              ))}
            </div>
          </fieldset>

          <fieldset className="form-field">
            <legend>Saison{seasons === null && <span className="small muted">Aus den Zutaten: {seasonsText(auto.seasons)}</span>}</legend>
            <div className="chips">
              <button type="button" className="chip" aria-pressed={seasons === null} onClick={() => setSeasons(null)}>Automatisch</button>
              {SEASONS.map((s) => (
                <button type="button" key={s.id} className="chip" aria-pressed={!!seasons?.includes(s.id)} style={{ "--c": s.color } as React.CSSProperties}
                  onClick={() => setSeasons((l) => {
                    const next = l?.includes(s.id) ? l.filter((x) => x !== s.id) : [...(l ?? []), s.id];
                    return next.length ? next : null; // nichts mehr gewählt: wieder automatisch
                  })}>{s.label}</button>
              ))}
              <button type="button" className="chip" aria-pressed={seasons?.length === 0} onClick={() => setSeasons([])}>Immer</button>
            </div>
          </fieldset>

          <div className="form-field form-veg" role="group" aria-label="Ernährung">
            <span>Ernährung{diet === "auto" && veg.value !== null && <span className="small muted" title={veg.because && `Wegen ${veg.because}`}>Aus den Zutaten: {veg.vegan ? "vegan" : veg.value ? "vegetarisch" : "mit Fleisch oder Fisch"}</span>}</span>
            <div className="chips">
              {([["auto", "Automatisch"], ["veg", "Vegetarisch"], ["vegan", "Vegan"], ["nein", "Nein"]] as const).map(([d, label]) => (
                <button key={d} type="button" className="chip" aria-pressed={diet === d} onClick={() => setDiet(d)}
                  aria-label={d === "nein" ? "Nicht vegetarisch" : undefined}>{label}</button>
              ))}
            </div>
          </div>
        </div>
        <div {...panel("ingredients")}>
          <Field id="servings" label="Menge">
            <span className="pair">
              <input id="servings" className="field" inputMode="decimal" value={servings} onChange={(e) => setServings(e.target.value)} />
              <input className="field" value={unit} onChange={(e) => setUnit(e.target.value)} aria-label="Einheit der Menge" maxLength={40} list="units" />
              <datalist id="units"><option value="Personen" /><option value="Portionen" /><option value="Stück" /></datalist>
            </span>
          </Field>
          <Field id="ingredients" label="Zutaten" hint="Eine Zutat pro Zeile. Zwischentitel enden mit einem Doppelpunkt.">
            <Area id="ingredients" rows={6} value={ingredients} onChange={setIngredients} placeholder={"Teig:\n200 g Mehl\n½ TL Salz\n1 Ei"} />
          </Field>
        </div>
        <div {...panel("steps")}>
          <div className="form-row">
            <Field id="prep" label="Arbeitszeit"><input id="prep" className="field" value={prep} onChange={(e) => setPrep(e.target.value)} placeholder="30 Min." /></Field>
            <Field id="total" label="Gesamtzeit"><input id="total" className="field" value={total} onChange={(e) => setTotal(e.target.value)} placeholder="1 Std. 15 Min." /></Field>
          </div>
          <Field id="steps" label="Zubereitung" hint="Ein Schritt pro Zeile. Die Nummern kommen von selbst.">
            <Area id="steps" rows={6} value={steps} onChange={setSteps} placeholder={"Mehl und Salz mischen.\nEi verquirlen und dazugeben."} />
          </Field>
        </div>
        <div {...panel("more")}>
          <Field id="notes" label="Tipps zum Rezept"><Area id="notes" rows={2} value={notes} onChange={setNotes} maxLength={8000} /></Field>
          <Field id="description" label="Beschreibung"><Area id="description" rows={2} value={description} onChange={setDescription} maxLength={4000} /></Field>

          <div className="form-row">
            <Field id="source" label="Quelle"><input id="source" className="field" value={sourceName} onChange={(e) => setSourceName(e.target.value)} placeholder="Omas Kochbuch, Seite 12" maxLength={200} /></Field>
            <Field id="source-url" label="Link zur Quelle"><input id="source-url" className="field" inputMode="url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} maxLength={2000} /></Field>
          </div>

          {!existing && cookbooks.length > 0 && (
            <fieldset className="form-field">
              <legend>In Kochbuch legen</legend>
              <div className="chips">
                {cookbooks.map((c) => (
                  <button type="button" key={c.id} className="chip" style={{ "--c": bookColor(c.id) } as React.CSSProperties} aria-pressed={books.includes(c.id)}
                    onClick={() => setBooks((l) => (l.includes(c.id) ? l.filter((x) => x !== c.id) : [...l, c.id]))}>{c.name}</button>
                ))}
              </div>
            </fieldset>
          )}
        </div>
      </form>

      {choosing && (
        <Sheet title="Bild zum Rezept" onClose={() => setChoosing(false)}>
          <CameraButton label="Foto aufnehmen" max={1} className="btn wide" ratio={PHOTO_RATIO} onPhotos={(f) => take(f[0])} />
          <button type="button" className="btn wide" onClick={() => picker.current?.click()}><IconImages size={20} /> Bild wählen</button>
          {hasImage && (
            <button type="button" className="btn wide" disabled={busy} onClick={async () => {
              const blob = image ?? (await downloadImage(existing!.image_path!).catch(() => null));
              setChoosing(false);
              if (blob) setCropping(blob);
              else toast("Das Bild lässt sich gerade nicht laden.");
            }}><IconCrop size={20} /> Ausschnitt ändern</button>
          )}
          {hasImage && (
            <button type="button" className="text-btn" onClick={() => {
              setImage(null);
              if (existing?.image_path) setDropImage(true);
              setChoosing(false);
            }}>Bild entfernen</button>
          )}
        </Sheet>
      )}
      {cropping && (
        <CropSheet photo={cropping} ratio={PHOTO_RATIO} onClose={() => setCropping(null)} onDone={(f) => {
          setImage(f);
          setCropping(null);
        }} />
      )}
      {conflict && (
        <Sheet title="Inzwischen geändert" onClose={() => setConflict(false)}>
          <p>
            {(latest?.updated_by && people[latest.updated_by]) || "Jemand"} hat dieses Rezept geändert, während du daran gearbeitet hast.
          </p>
          <button className="btn primary wide" onClick={() => {
            setConflict(false);
            void save(true);
          }}>Meine Fassung speichern</button>
          <button className="btn wide" onClick={() => {
            setConflict(false);
            onReload?.();
          }}>Meine verwerfen und neue laden</button>
        </Sheet>
      )}
      {blocker.state === "blocked" && (
        <Sheet title="Nicht gespeichert" onClose={() => blocker.reset()}>
          <p>Wenn du jetzt gehst, gehen deine Eingaben verloren.</p>
          <button className="btn primary wide" onClick={() => blocker.reset()}>Weiter bearbeiten</button>
          <button className="btn wide" onClick={() => blocker.proceed()}><IconClose size={18} /> Verwerfen</button>
        </Sheet>
      )}
    </main>
  );
}
