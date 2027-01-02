# Casserole

Rezepte aus allen Quellen an einem Ort: von Webseiten, vom Foto oder von Hand. Mit Kategorien, Bewertung, eigenen Fotos und Bemerkungen und gemeinsamen Kochbüchern.

Casserole ist eine Web-App. Auf dem Handy im Browser öffnen und «Zum Home-Bildschirm» wählen, dann verhält sie sich wie eine normale App.

## Aufbau

| Teil | Ort |
| --- | --- |
| Oberfläche | React, TypeScript, Vite in `src/` |
| Datenbank, Login, Bilder, Live-Abgleich | Supabase, Schema in `supabase/migrations/` |
| Import von Links und Fotos | Edge Function in `supabase/functions/import-recipe/` |
| Veröffentlichung | GitHub Pages über `.github/workflows/deploy.yml` |

### Wer sieht was

Ein Rezept gehört genau einer Person. Andere sehen es über ein gemeinsames Kochbuch, eine geteilte Sammlung, eine Einzelfreigabe oder den gemeinsamen Wochenplan. Es gibt keine Kopien, alle arbeiten am selben Eintrag. Beim Teilen wählt man «Darf bearbeiten» oder «Nur ansehen», später auch pro Person. Über den Wochenplan sieht man Rezepte nur. Löschen darf nur, wem es gehört. «Alle teilen» nimmt auf Wunsch den Wochenplan mit der Einkaufsliste mit. Der Link enthält dann zwei Einladungen (`src/lib/invite.ts`). Durchgesetzt wird das in der Datenbank (Row Level Security), nicht in der Oberfläche.

Vor jeder Änderung hebt die Datenbank die bisherige Fassung auf, höchstens 20 pro Rezept und ohne Bild. Unter «Frühere Fassungen» lässt sie sich zurückholen.

### Konten

Neue Konten gehen nur mit einem gültigen Einladungslink (Trigger `require_invite`), das erste ausgenommen. «Konto löschen» entfernt alle eigenen Rezepte, Bilder und Bemerkungen.

### Ohne Konto

«Ohne Konto starten» auf der Anmeldeseite legt alles nur auf dem Gerät ab. `src/lib/localBackend.ts` beantwortet dann dieselben Aufrufe wie Supabase aus IndexedDB, der Rest der App merkt davon nichts. Teilen und das automatische Lesen von Fotos und Webseiten brauchen ein Konto. Nach der Anmeldung lassen sich die Rezepte vom Gerät übernehmen.

### Ohne Empfang

Rezepte bleiben lesbar. Neue und geänderte Rezepte samt Bild und Bewertungen warten auf dem Gerät (`src/lib/outbox.ts`) und gehen hinaus, sobald es wieder Empfang gibt. Hat inzwischen jemand anderes dasselbe Rezept geändert, steht jene Fassung unter «Frühere Fassungen».

### Sicherung

«Rezepte sichern» unter Konto schreibt alles in eine ZIP-Datei (`src/lib/backup.ts`): Bilder, eine im Browser lesbare Seite und die Daten zum Wiederherstellen. Der Gratisplan von Supabase macht selbst keine Sicherungen.

### Fehler und Betrieb

Fehler der App landen in `private.app_errors`, ohne Rezeptinhalte und Eingaben, und verschwinden nach 60 Tagen. `wach.yml` fragt die Datenbank zweimal täglich ab, damit Supabase das Gratisprojekt nicht pausiert, und schlägt fehl, wenn in den letzten 24 Stunden Fehler kamen. GitHub schickt dann eine E-Mail. Nach 60 Tagen ohne Änderung am Repo schaltet GitHub solche Läufe ab; unter Actions lassen sie sich wieder einschalten.

### Ausschnitt

Alle Fotos lassen sich zuschneiden (`src/components/CropSheet.tsx`, Rechnung in `src/lib/crop.ts`): Rezeptbilder in der Form 4:3, alles andere frei. Bis zum Speichern bleibt das ganze Foto da, danach nur noch der Ausschnitt.

### Widget

Am Computer nimmt ein kleines, schwebendes Fenster Links, Text und Bilder entgegen (`src/components/Widget.tsx`). In Chrome und Edge bleibt es immer vorne.

### Import

- **Link:** Die Function liest die strukturierten Rezeptdaten (schema.org), die Rezeptseiten für Suchmaschinen mitliefern. Fehlen sie, wertet Gemini den Seitentext aus.
- **Foto:** Gemini überträgt den Text: Zutaten und Mengen exakt, die Schritte knapp in eigenen Worten. Wörtliches Abschreiben gedruckter Texte sperrt Google («RECITATION»). Ist auf der Seite das Gericht abgebildet, wird es als Rezeptbild ausgeschnitten.
- **Instagram:** Screenshots oder der kopierte Text des Beitrags, ausgewertet durch Gemini. Automatisch abgefragt werden Beiträge nicht, das untersagt Meta.
- **Limit** pro Person und Tag: 40 Foto- und Text-Importe und 150 Link-Importe. Für alle zusammen: 120 und 450.

### Saison

Casserole leitet die Jahreszeiten aus den Zutaten ab (`src/lib/seasons.ts`), nach dem Schweizer Saisonkalender. Verarbeitetes wie Tomatenpüree, Dosen oder Tiefgekühltes zählt nicht. Ein Rezept ohne Saisonzutaten passt immer. Im Formular lässt sich die Saison von Hand setzen.

### Kochbuch als PDF

Das PDF entsteht im Browser (`src/lib/pdf.ts`), mit Titelseite, Inhaltsverzeichnis und Register nach Gängen: Apéro zu Beginn, Desserts zum Schluss (`src/lib/cookbook.ts`). Jedes Rezept steht einmal im Buch, auf A4 hoch und möglichst auf einer Seite. Dafür passen sich Foto und Schrift an, nur sehr lange Rezepte bekommen zwei Seiten. Die Schriften in `src/assets/pdf/` sind feste Schnitte der variablen Schriften der App (SIL Open Font License).

### Wochenplaner

Der Wochenplan ordnet jedem Tag bis zu zehn Rezepte zu (`src/lib/week.ts`, `src/lib/weekPlan.ts`) und lässt sich teilen. Daraus entsteht mit einem Tippen die Einkaufsliste der Woche (`src/lib/shoppingState.ts`). Vorschläge erscheinen einzeln, am längsten nicht geöffnete zuerst: rauf wischen plant für den nächsten freien Tag, runter wischen bringt das nächste Rezept. Schütteln (`src/lib/shake.ts`) lost überall in der App einen Hauptgang aus.

### Einkaufsliste

`src/lib/shopping.ts` zählt gleiche Zutaten mehrerer Rezepte zusammen, rundet auf Einkaufsmengen und sortiert nach Abteilung. Abhaken geht auch ohne Empfang.

### Gemeinsam planen

Wochenplan und Einkaufsliste gehören zusammen (`src/lib/plan.ts`). Jede Person ist in genau einem Plan. Wer eine Einladung annimmt, wechselt in den Plan der anderen Person, und beide sind darin gleichberechtigt. Eingeplante Rezepte werden für alle im Plan sichtbar, Rezepte von Dritten nicht. Änderungen gelten sofort auf dem Gerät, warten dort und gehen einzeln an die Datenbank. So überschreibt niemand die andere Person.

## Einrichten

1. **Gemini-Schlüssel:** Supabase, Edge Functions, Secrets: `GEMINI_API_KEY`. Optional `GEMINI_MODEL`, Vorgabe ist `gemini-3.8-flash`. Ist es überlastet, springen andere Modelle ein.
2. **Adresse der App:** Supabase, Authentication, URL Configuration: Site URL und Redirect URL auf die Adresse der App setzen.
3. **E-Mail-Bestätigung:** Supabase verschickt ohne eigenen Mailserver nur an Mitglieder des eigenen Supabase-Teams. Entweder unter Authentication, Sign In / Providers, Email die Option «Confirm email» ausschalten oder einen eigenen SMTP-Server hinterlegen. Ohne SMTP funktioniert auch «Passwort vergessen» nur für Team-Mitglieder.
4. **GitHub Pages:** Settings, Pages, Source: GitHub Actions.

Die Werte in `.env` sind öffentlich und dürfen im Repo stehen. Der Gemini-Schlüssel gehört nie hierhin.

## Android-App

`android/` ist eine schlanke Hülle (WebView, ab Android 10), die die veröffentlichte Web-App lädt und fest im Teilen-Menü steht. Änderungen an der Web-App erscheinen darin ohne neue APK. `android/build.sh` baut und unterschreibt `public/casserole.apk`, die mit der App veröffentlicht wird. Der Schlüssel liegt ausserhalb des Repos. Für eine neue APK `versionCode` erhöhen und denselben Schlüssel verwenden, sonst lässt sie sich nicht über die alte installieren. Was die Seite von der Hülle braucht, steht in `src/lib/androidApp.ts`. Dazu `NEWEST` in `src/components/AndroidApp.tsx` und `version()` in `MainActivity.java` nachführen, dann weist die App selbst auf die neue Fassung hin. Nach dem Speichern von Geteiltem und bei der Zurück-Taste auf der ersten Seite läuft der Schlussfilm (`src/lib/closing.ts`), danach legt sich die App in den Hintergrund.

`android.yml` baut eine Testfassung und teilt auf einem simulierten Handy aus Chrome, Firefox, Google Fotos und mit echten Screenshots.

## Entwickeln

```sh
npm install
npm run dev      # http://localhost:5173/casserole/
npm test         # Zutaten, Zeiten, Suche, Rezeptdaten aus Webseiten
npm run build
```

Browsertests und Zugriffsregeln laufen vor jeder Veröffentlichung (`deploy.yml`). Scheitern sie, bleibt die bisherige Fassung online. Auf dem eigenen Rechner (Linux) brauchen sie Postgres, Chrome, Deno und `pip install playwright`:

```sh
e2e/alles.sh                                # alles, rund 4 Minuten
e2e/start.sh && python3 e2e/sicher.py       # ein einzelner Test
e2e/start.sh datenbank                      # nur supabase/tests/access.sql
```

`e2e/` startet dafür eine leere Datenbank mit den echten Migrationen, PostgREST, die Function und die gebaute App. Nachgestellt sind nur Anmeldung, Dateiablage, fremde Webseiten und Gemini.

Function veröffentlichen: `npx supabase functions deploy import-recipe`
