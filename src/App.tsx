import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { createHashRouter, Link, NavLink, Outlet, ScrollRestoration, useLocation, useRouteError } from "react-router";
import { RouterProvider } from "react-router/dom";
import { IconAgain, IconBook, IconCart, IconFile, IconPot, IconShare, IconUser } from "./components/Icons.tsx";
import { AddPot, Logo } from "./components/Logo.tsx";
import { PdfSheet } from "./components/PdfSheet.tsx";
import { ShareSheet } from "./components/ShareSheet.tsx";
import { Empty, Toaster } from "./components/ui.tsx";
import { useShopping } from "./lib/shoppingList.ts";
import { clearDevice, StoreProvider, useStore } from "./lib/store.tsx";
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

/** Oben fest, was alle Rezepte betrifft. Gleich gebaut wie die Navigation unten. */
function Quick() {
  const { recipes, people, me } = useStore();
  const { empty } = useShopping(me);
  const shopping = useLocation().pathname === "/einkauf";
  const [sheet, setSheet] = useState<"share" | "pdf" | null>(null);
  if (!recipes.length) return null;
  return (
    <>
      <div className="quick" role="group" aria-label="Alle Rezepte">
        <button type="button" onClick={() => setSheet("share")} title="Alle teilen"><IconShare /><span>Alle teilen</span></button>
        <button type="button" onClick={() => setSheet("pdf")} title="Als PDF"><IconFile /><span>Als PDF</span></button>
        <Link to={empty ? "/?wahl=1" : "/einkauf"} className={shopping ? "on" : ""} aria-current={shopping ? "page" : undefined} title="Einkaufsliste"><IconCart /><span>Einkaufsliste</span></Link>
      </div>
      {sheet === "share" && <ShareSheet target={{ kind: "collection" }} onClose={() => setSheet(null)} />}
      {sheet === "pdf" && <PdfSheet recipes={recipes} name={`Rezepte von ${people[me] ?? "mir"}`} onClose={() => setSheet(null)} />}
    </>
  );
}

function Layout() {
  const { ready, offline } = useStore();
  const { pathname } = useLocation();
  const cooking = /^\/rezept\/[^/]+$/.test(pathname);
  return (
    <div className={`app${cooking ? " cooking" : ""}`}>
      <header className="top">
        <Link to="/" className="brand"><Logo size={34} /><span>Casserole</span></Link>
        <Quick />
        <nav className="nav" aria-label="Hauptmenü">
          <NavLink to="/" end><IconPot /><span>Rezepte</span></NavLink>
          <NavLink to="/kochbuecher"><IconBook /><span>Kochbücher</span></NavLink>
          <NavLink to="/neu" className="nav-add"><AddPot /><span>Erfassen</span></NavLink>
          <NavLink to="/vorschlaege"><IconAgain /><span>Vorschläge</span></NavLink>
          <NavLink to="/konto"><IconUser /><span>Konto</span></NavLink>
        </nav>
      </header>
      {offline && <p className="offline" role="status">Keine Verbindung. Du siehst den letzten Stand.</p>}
      {ready ? <Outlet /> : <main className="page" aria-busy="true"><p className="visually-hidden">Wird geladen</p></main>}
      <ScrollRestoration getKey={(l) => (l.pathname === "/" ? "rezepte" : l.key)} />
    </div>
  );
}

function Crash() {
  const error = useRouteError();
  useEffect(() => console.error(error), [error]);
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
      { path: "/vorschlaege", element: <Suggestions /> },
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

export function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [recovering, setRecovering] = useState(false);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
      if (event === "SIGNED_OUT") clearDevice();
      setSession(s);
    });
    return () => data.subscription.unsubscribe();
  }, []);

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
