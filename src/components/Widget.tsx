import { type DragEvent, type FormEvent, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router";
import { putShared } from "../lib/shared.ts";
import { Logo } from "./Pot.tsx";
import { toast } from "./ui.tsx";

/**
 * Kleines Fenster am Computer, das über dem Browser schwebt. Links, markierter Text und Bilder lassen sich hineinziehen.
 * Chrome und Edge halten es immer vorne (Document Picture-in-Picture), andere Browser zeigen ein gewöhnliches kleines Fenster.
 */
export const floats = "documentPictureInPicture" in window;
const SIZE = { width: 300, height: 370 };

let show: ((w: Window | null) => void) | null = null;
let current: Window | null = null;

export async function openWidget() {
  if (current && !current.closed) return current.focus();
  const w = floats ? await window.documentPictureInPicture.requestWindow(SIZE)
    : window.open("", "casserole-widget", `popup,width=${SIZE.width},height=${SIZE.height}`);
  if (!w) return toast("Der Browser hat das Fenster blockiert. Erlaube Pop-ups für Casserole.");
  w.document.title = "Casserole";
  w.document.documentElement.lang = "de-CH";
  w.document.head.replaceChildren(...[...document.querySelectorAll("style, link[rel=stylesheet]")].map((n) => {
    const copy = n.cloneNode(true) as HTMLElement;
    if (n instanceof HTMLLinkElement) copy.setAttribute("href", n.href);
    return copy;
  }));
  w.document.body.className = "widget-body";
  w.addEventListener("pagehide", () => {
    if (current !== w) return;
    current = null;
    show?.(null);
  });
  current = w;
  show?.(w);
}

export function Widget() {
  const [win, setWin] = useState<Window | null>(null);
  const [over, setOver] = useState(false);
  const [note, setNote] = useState("");
  const navigate = useNavigate();
  useEffect(() => {
    show = setWin;
    const close = () => current?.close(); // Ohne Casserole nützt es nichts mehr
    window.addEventListener("pagehide", close);
    return () => {
      show = null;
      window.removeEventListener("pagehide", close);
      close();
    };
  }, []);
  if (!win) return null;

  const take = async (text: string, photos: File[] = []) => {
    if (!text.trim() && !photos.length) return setNote("Damit kann Casserole nichts anfangen. Ziehe einen Link, Text oder ein Bild hierher.");
    await putShared(text, photos);
    navigate(`/neu?geteilt=${Date.now()}`);
    setNote("Angekommen. Casserole liest das Rezept.");
    window.focus();
  };
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const d = e.dataTransfer;
    const photos = [...d.files].filter((f) => f.type.startsWith("image/")).slice(0, 5);
    const link = d.getData("text/uri-list").split(/\r?\n/).find((l) => l && !l.startsWith("#")) ?? "";
    const text = d.getData("text/plain");
    void take(photos.length ? link : text && text !== link ? `${text}\n${link}` : link, photos);
  };
  return createPortal(
    <main className="widget" data-over={over ? "" : undefined} onDragOver={(e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      setOver(true);
    }} onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setOver(false)} onDrop={drop}>
      <div className="widget-drop"><Logo size={64} /><p><b>Rezept hierher ziehen</b><br />Link, markierten Text oder Bild</p></div>
      <form onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const f = e.currentTarget;
        const link = String(new FormData(f).get("link"));
        f.reset();
        void take(link);
      }}>
        <input className="field" name="link" placeholder="Oder Link einfügen" aria-label="Link zum Rezept" autoComplete="off" required />
        <button className="btn primary">Holen</button>
      </form>
      <p className="small" role="status">{note}</p>
      {note.startsWith("Angekommen") && <button type="button" className="btn wide" onClick={() => window.focus()}>Zu Casserole</button>}
    </main>,
    win.document.body,
  );
}
