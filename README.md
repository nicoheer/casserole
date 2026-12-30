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

Ein Rezept gehört genau einer Person. Andere sehen es über ein gemeinsames Kochbuch, eine geteilte Sammlung, eine Einzelfreigabe oder den gemeinsamen Wochenplan. Es gibt keine Kopien, alle arbeiten am selben Eintrag. Wer ein Rezept sieht, darf es bearbeiten. Löschen darf nur, wem es gehört. Durchgesetzt wird das in der Datenbank (Row Level Security), nicht in der Oberfläche.

### Import

- **Link:** Die Function liest die strukturierten Rezeptdaten (schema.org), die Rezeptseiten für Suchmaschinen mitliefern. Fehlen sie, wertet Gemini den Seitentext aus.
- **Foto:** Gemini überträgt den Text: Zutaten und Mengen exakt, die Schritte knapp in eigenen Worten. Wörtliches Abschreiben gedruckter Texte sperrt Google («RECITATION»). Ist auf der Seite das Gericht abgebildet, wird es als Rezeptbild ausgeschnitten.
- **Instagram:** Screenshots oder der kopierte Text des Beitrags, ausgewertet durch Gemini. Automatisch abgefragt werden Beiträge nicht, das untersagt Meta.
- **Limit** pro Person und Tag: 40 Foto- und Text-Importe und 150 Link-Importe.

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

Wenn alle ein Konto haben, unter Authentication neue Registrierungen ausschalten. Sonst kann jede Person mit dem Link zur App ein Konto eröffnen und Foto-Importe auf deine Rechnung machen.

Die Werte in `.env` sind öffentlich und dürfen im Repo stehen. Der Gemini-Schlüssel gehört nie hierhin.

## Android-App

`android/` ist eine dünne Hülle (Trusted Web Activity): Casserole läuft in Chrome, steht aber fest im Teilen-Menü. Der Inhalt aktualisiert sich mit der Webseite, ein neues APK braucht es nur bei Änderungen in `android/`. `deploy.yml` baut und unterschreibt es mit dem Secret `ANDROID_KEY` (Form `passwort:base64` einer PKCS12-Datei, Alias `casserole`) und legt es als `casserole.apk` neben die App. Ohne Secret gibt es keinen Download-Knopf.

Damit Chrome die Adresszeile weglässt und Bilder annimmt, muss `https://nicoheer.github.io/.well-known/assetlinks.json` (Repo `nicoheer.github.io`) den Fingerabdruck dieses Schlüssels nennen. `android.yml` prüft auf dem Zweig `android-app` das Teilen aus echten Apps auf einem simulierten Handy.

## Entwickeln

```sh
npm install
npm run dev      # http://localhost:5173/casserole/
npm test         # Zutaten, Zeiten, Suche, Rezeptdaten aus Webseiten
npm run build
```

Zugriffsregeln prüfen (läuft in einer Transaktion und hinterlässt nichts):

```sh
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/access.sql
```

Function veröffentlichen: `npx supabase functions deploy import-recipe`
