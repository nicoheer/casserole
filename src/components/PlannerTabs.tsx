import { NavLink } from "react-router";
import { isoDay, mondayOf } from "../lib/week.ts";

/** Die zwei Ansichten des Wochenplaners. Die Woche bleibt beim Wechsel dieselbe, Vorschläge gibt es nur ab der laufenden. */
export function PlannerTabs({ monday }: { monday: string }) {
  const now = mondayOf(isoDay());
  const search = monday === now ? "" : `?w=${monday}`;
  return (
    <nav className="planner-tabs" aria-label="Wochenplaner">
      <NavLink to={{ pathname: "/woche", search }} end replace>Plan</NavLink>
      <NavLink to={{ pathname: "/woche/vorschlaege", search: monday < now ? "" : search }} replace>Vorschläge</NavLink>
    </nav>
  );
}
