import type { Session } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { createHashRouter, Link, Navigate, NavLink, Outlet, ScrollRestoration, useLocation, useRouteError } from "react-router";
import { RouterProvider } from "react-router/dom";
import { IconBook, IconCart, IconFile, IconPot, IconShare, IconUser, IconWeek } from "./components/Icons.tsx";
import { Imprint } from "./components/Imprint.tsx";
import { AddPot, Logo } from "./components/Pot.tsx";
import { PdfSheet } from "./components/PdfSheet.tsx";
import { drawMain, RandomSheet } from "./components/Planning.tsx";
import { ShareSheet } from "./components/ShareSheet.tsx";
import { TakeOverOnce } from "./components/TakeOver.tsx";
import { Widget } from "./components/Widget.tsx";
import { Tour } from "./components/Tour.tsx";
import { Empty, Toaster } from "./components/ui.tsx";
import { androidApp } from "./lib/androidApp.ts";
import { forgetGuest, guest } from "./lib/guest.ts";
import { inviteInHash, rememberedInvite } from "./lib/invite.ts";
import { useShoppingItems } from "./lib/shoppingList.ts";
import { useShake } from "./lib/shake.ts";
import { report } from "./lib/report.ts";
import { staysSignedIn } from "./lib/stay.ts";
import { clearDevice, clearRecipes, StoreProvider, useStore } from "./lib/store.tsx";
import { supabase } from "./lib/supabase.ts";
import { Account } from "./pages/Account.tsx";
import { Add } from "./pages/Add.tsx";
import { Auth, NewPassword } from "./pages/Auth.tsx";
import { CookbookPage, Cookbooks } from "./pages/Cookbooks.tsx";
import { Invite } from "./pages/Invite.tsx";
import { Library } from "./pages/Library.tsx";
import { EditRecipe, NewRecipe } from "./pages/RecipeForm.tsx";
import { RecipePage } from "./pages/RecipePage.tsx";
import { Shopping } from "./pages/Shopping.tsx";
import { Suggestions } from "./pages/Suggestions.tsx";
import { Week } from "./pages/Week.tsx";

/** Oben fest, was alle Rezepte betrifft, und das Konto. Gleich gebaut wie die Navigation unten. */
function Quick() {
  const { recipes, people, me } = useStore();
  const [sheet, setSheet] = useState<"share" | "pdf" | null>(null);
  return (
    <>
      <div className="quick">
        {recipes.length > 0 && <>
        <button type="button" onClick={() => setSheet("share")} title="Alle teilen"><IconShare /><span>Alle teilen</span></button>
        <button type="button" onClick={() => setSheet("pdf")} title="Als PDF"><IconFile /><span>Als PDF</span></button>
        </>}
        <NavLink to="/konto" className={({ isActive }) => (isActive ? "on" : "")} title="Konto"><IconUser /><span>Konto</span></NavLink>
      </div>
      {sheet === "share" && <ShareSheet target={{ kind: "collection" }} onClose={() => setSheet(null)} />}
      {sheet === "pdf" && <PdfSheet recipes={recipes} name={`Rezepte von ${people[me] ?? "mir"}`} onClose={() => setSheet(null)} />}
    </>
  );
}

/** Schütteln, überall in der App: ein zufälliger Hauptgang. Nochmals schütteln bringt den nächsten. */
function Random() {
  const { recipes } = useStore();
  const [shown, setShown] = useState<{ id: string | null; n: number } | null>(null);
  const draw = useCallback(() => setShown((s) => ({ id: drawMain(recipes, s?.id ?? undefined), n: s ? s.n : Date.now() })), [recipes]);
  useShake(() => {
    if (document.querySelector("dialog.camera[open], dialog.viewer[open], dialog.tour[open], dialog.imprint[open], .day-list")) return;
    navigator.vibrate?.(60);
    draw();
  });
  return shown && <RandomSheet key={shown.n} id={shown.id} onAgain={draw} onClose={() => setShown(null)} />;
}

function Layout() {
  const { ready, offline, waiting, me, recipes } = useStore();
  const toBuy = useShoppingItems(me, recipes).open;
  const { pathname } = useLocation();
  const [imprint, setImprint] = useState(false);
  const cooking = /^\/rezept\/[^/]+$/.test(pathname);
  return (
    <div className={`app${cooking ? " cooking" : ""}`}>
      <header className="top">
        <button type="button" className="brand" onClick={() => setImprint(true)} aria-label="Casserole, Impressum" title="Impressum"><Logo size={34} /><span>Casserole</span></button>
        <Quick />
        <nav className="nav" aria-label="Hauptmenü">
          <NavLink to="/" end><IconPot /><span>Rezepte</span></NavLink>
          <NavLink to="/woche"><IconWeek /><span>Wochenplaner</span></NavLink>
          <NavLink to="/neu" className="nav-add"><AddPot /><span>Erfassen</span></NavLink>
          <NavLink to="/kochbuecher"><IconBook /><span>Kochbücher</span></NavLink>
          <NavLink to="/einkauf"><IconCart /><span>Einkaufsliste</span>{toBuy > 0 && <b className="nav-count"><span className="visually-hidden">, noch </span>{toBuy > 99 ? "99+" : toBuy}</b>}</NavLink>
        </nav>
      </header>
      {(offline || waiting > 0) && (
        <p className="offline" role="status">
          {offline && "Keine Verbindung. Du siehst den letzten Stand. "}
          {waiting > 0 && `${waiting} ${waiting === 1 ? "Änderung wartet" : "Änderungen warten"} auf die Übertragung.`}
        </p>
      )}
      {ready ? <Outlet /> : <main className="page" aria-busy="true"><p className="visually-hidden">Wird geladen</p></main>}
      <Random />
      <Widget />
      {ready && <Tour />}
      {ready && !guest && <TakeOverOnce />}
      {imprint && <Imprint onClose={() => setImprint(false)} />}
      <ScrollRestoration getKey={(l) => (l.pathname !== "/" ? l.key : l.search.includes("wahl=") ? "auswahl" : "rezepte")} />
    </div>
  );
}

function Crash() {
  const error = useRouteError();
  useEffect(() => {
    console.error(error);
    report(error);
  }, [error]);
  return (
    <main className="page">
      <Empty title="Hier ist etwas übergekocht">
        <p>Die Seite konnte nicht angezeigt werden. Deine Rezepte sind davon nicht betroffen.</p>
        <button className="btn primary" onClick={() => location.reload()}>Neu laden</button>
        <a className="text-btn" href="#/" onClick={() => setTimeout(() => location.reload())}>Zu allen Rezepten</a>
      </Empty>
    </main>
  );
}

/** Die Vorschläge waren früher ein eigener Menüpunkt */
const OldSuggestions = () => <Navigate to={{ pathname: "/woche/vorschlaege", search: useLocation().search }} replace />;

const router = createHashRouter([
  {
    element: <Layout />,
    errorElement: <Crash />,
    children: [
      { path: "/", element: <Library /> },
      { path: "/rezept/:id", element: <RecipePage /> },
      { path: "/rezept/:id/bearbeiten", element: <EditRecipe /> },
      { path: "/neu", element: <Add /> },
      { path: "/neu/pruefen", element: <NewRecipe /> },
      { path: "/kochbuecher", element: <Cookbooks /> },
      { path: "/kochbuch/:id", element: <CookbookPage /> },
      { path: "/woche", element: <Week /> },
      { path: "/woche/vorschlaege", element: <Suggestions /> },
      { path: "/vorschlaege", element: <OldSuggestions /> },
      { path: "/einkauf", element: <Shopping /> },
      { path: "/einladung/:token", element: <Invite /> },
      { path: "/konto", element: <Account /> },
      {
        path: "*",
        element: <main className="page"><Empty title="Diese Seite gibt es nicht"><Link className="btn" to="/">Zu allen Rezepten</Link></Empty></main>,
      },
    ],
  },
]);

if (androidApp) window.androidShared = () => void router.navigate(`/neu?geteilt=${Date.now()}`); // die Zahl macht jede Adresse neu

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [recovering, setRecovering] = useState(false);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      if (event === "SIGNED_OUT") clearDevice();
      // Ohne «Angemeldet bleiben» sollen nach dem Schliessen auch die Rezepte nicht auf dem Gerät liegen
      if (event === "INITIAL_SESSION" && !s && !staysSignedIn()) clearRecipes();
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // Nach der Bestätigung per E-Mail zurück zur Einladung
  const signedIn = !!session;
  useEffect(() => {
    if (!signedIn || guest) return;
    forgetGuest(); // Wer angemeldet ist, startet auch das nächste Mal so
    const token = rememberedInvite();
    if (token && !inviteInHash()) void router.navigate(`/einladung/${token}`);
  }, [signedIn]);

  if (session === undefined) return null;
  return (
    <>
      {!session ? <Auth />
        : recovering ? <NewPassword onDone={() => setRecovering(false)} />
        : (
          <StoreProvider key={session.user.id} session={session}>
            <RouterProvider router={router} />
          </StoreProvider>
        )}
      <Toaster />
    </>
  );
}
