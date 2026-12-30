import { useStore } from "../lib/store.tsx";
import { IconCamera, IconNote } from "./Icons.tsx";

/** Kleiner Zettel auf dem Rezeptbild: Es gibt eigene Fotos, Bemerkungen oder beides dazu */
export function EntryMark({ recipeId }: { recipeId: string }) {
  const { entries } = useStore();
  const own = entries.filter((e) => e.recipe_id === recipeId);
  const photo = own.some((e) => e.photos.length > 0), body = own.some((e) => e.body);
  if (!photo && !body) return null;
  const text = photo && body ? "Mit eigenem Foto und Bemerkung" : photo ? "Mit eigenem Foto" : "Mit Bemerkung";
  return (
    <span className="entry-mark" title={text}>
      {photo && <IconCamera size={18} />}
      {body && <IconNote size={18} />}
      <span className="visually-hidden">{text}</span>
    </span>
  );
}
