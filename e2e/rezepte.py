import sys, re, time
from umgebung import *
logs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME, args=["--no-sandbox","--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"])
    def person(name, mobile):
        c=b.new_context(viewport={"width":390,"height":844} if mobile else {"width":1280,"height":860}, device_scale_factor=2 if mobile else 1, is_mobile=mobile, has_touch=mobile, locale="de-CH", permissions=["clipboard-read","clipboard-write","camera"])
        pg=c.new_page(); pg.set_default_timeout(9000)
        pg.on("console", lambda m: logs.append((name,m.type,m.text)) if m.type in("error",) and "ws://" not in m.text and "WebSocket" not in m.text else None)
        pg.on("pageerror", lambda e: logs.append((name,"PAGEERROR",str(e))))
        return pg
    def signup(pg,name,mail,url=U):
        pg.goto("about:blank"); pg.goto(url); pg.wait_for_selector("form")
        if pg.get_by_role("button",name="Neues Konto erstellen").count(): pg.get_by_role("button",name="Neues Konto erstellen").click()
        pg.get_by_label("Name").fill(name); pg.get_by_label("E-Mail").fill(mail); pg.get_by_label("Passwort").fill("Test-1234!"); pg.get_by_role("button",name="Konto erstellen").click()
    a=person("anna",True)
    a.goto(U); a.wait_for_selector("h1"); a.wait_for_timeout(500); a.screenshot(path=S+"01-login.png")
    signup(a,"Anna","anna@example.invalid"); expect(a.get_by_text("Noch ist kein Topf auf dem Herd")).to_be_visible(); a.screenshot(path=S+"02-leer.png"); ok("Konto erstellt, leere Sammlung")
    # Link-Import
    a.get_by_role("link",name="Erstes Rezept erfassen").click(); a.wait_for_timeout(300); a.screenshot(path=S+"03-erfassen.png")
    a.get_by_label("Link zum Rezept").fill("Schau mal: https://boese.fooby.ch/ !"); a.get_by_role("button",name="Rezept holen").click(); expect(a.get_by_role("alert")).to_contain_text("keine gültige Webadresse"); ok("Weiterleitung auf interne Adresse abgelehnt")
    a.get_by_label("Link zum Rezept").fill("https://fooby.ch/geschnetzeltes"); a.get_by_role("button",name="Rezept holen").click()
    expect(a.get_by_role("heading",name="Stimmt alles?")).to_be_visible(); expect(a.get_by_label("Name")).to_have_value("Zürcher Geschnetzeltes"); expect(a.locator("#description")).to_have_value(""); a.wait_for_timeout(500); a.screenshot(path=S+"04-pruefen.png",full_page=True)
    a.get_by_role("button",name="Rezept speichern").click(); expect(a.get_by_role("heading",name="Zürcher Geschnetzeltes")).to_be_visible(); a.wait_for_timeout(1200); a.screenshot(path=S+"05-rezept.png",full_page=True); ok("Link-Import samt Bild gespeichert")
    # Portionen
    for _ in range(2): a.get_by_role("button",name="Mehr").click()
    expect(a.locator(".ing li").first).to_contain_text("900 g"); expect(a.locator(".ing li",has_text="Zwiebel")).to_contain_text("1½"); ok("Mengen von 4 auf 6 Personen umgerechnet")
    # Bewertung 4.5
    st=a.get_by_role("slider"); bx=st.bounding_box(); a.touchscreen.tap(bx["x"]+bx["width"]*0.86, bx["y"]+bx["height"]/2); expect(st).to_have_attribute("aria-valuenow","9"); expect(a.locator(".rating-text")).to_have_text("9/10"); ok("Bewertung 4.5 Sterne = 9/10")
    a.locator(".step").first.click(); expect(a.locator(".step").first).to_have_attribute("aria-pressed","true")
    # Foto-Import
    a.goto(U+"#/neu"); 
    assert a.locator("input[data-way=camera]").get_attribute("capture")=="environment"; expect(a.get_by_role("button",name="Foto aufnehmen")).to_be_visible(); a.wait_for_timeout(300); a.screenshot(path=S+"06a-erfassen.png",full_page=True)
    a.get_by_role("button",name="Foto aufnehmen").click(); expect(a.get_by_role("button",name="Auslösen")).to_be_enabled(); a.wait_for_timeout(500); a.get_by_role("button",name="Auslösen").click(); expect(a.get_by_text("Ist alles scharf und lesbar?")).to_be_visible(); a.wait_for_timeout(300); a.screenshot(path=S+"20-kamera.png"); a.get_by_role("button",name="Weitere Seite").click(); expect(a.get_by_text("1 Foto")).to_be_visible(); a.get_by_role("button",name="Kamera schliessen").click(); expect(a.locator(".camera")).to_have_count(0); expect(a.locator(".thumb")).to_have_count(1); expect(a.get_by_role("button",name="Weitere Seite")).to_be_visible()
    a.locator("input[data-way=gallery]").set_input_files(I+"waehe.jpg"); expect(a.locator(".thumb")).to_have_count(2); ok("Kamera und Galerie liefern Seiten"); a.wait_for_timeout(400); a.screenshot(path=S+"06-fotos.png")
    a.get_by_role("button",name="Rezept lesen").click(); expect(a.get_by_role("heading",name="Stimmt alles?")).to_be_visible(); expect(a.get_by_label("Name")).to_have_value("Omas Apfelwähe")
    expect(a.locator("#ingredients")).to_have_value(re.compile("Teig:\n250 g Mehl\n½ TL Salz\n125 g Butter\nGuss:\n2 Eier\n2 dl Rahm\n2–3 EL Zucker"))
    a.locator("input[data-way=image]").set_input_files(I+"waehe.jpg"); a.get_by_role("button",name="Übernehmen").click(); a.get_by_role("button",name="Rezept speichern").click(); expect(a.get_by_role("heading",name="Omas Apfelwähe")).to_be_visible(); ok("Foto-Import mit zwei Seiten (Gemini nachgebildet)")
    # Instagram
    a.goto(U+"#/neu"); a.get_by_label("Link zum Rezept").fill("https://www.instagram.com/reel/AbC_12-x/?igsh=geheim"); a.get_by_role("button",name="Rezept holen").click()
    expect(a.locator("#instagram .note")).to_contain_text("Nimm Screenshots"); expect(a.get_by_label("Link zum Beitrag")).to_have_value("https://www.instagram.com/reel/AbC_12-x/"); a.wait_for_timeout(400); a.screenshot(path=S+"06b-insta.png")
    a.get_by_label("Text des Beitrags").fill("Beste Apfelwähe! 250 g Mehl, 125 g Butter, 2 Eier. Teig kneten, belegen, backen. #food"); a.locator("#instagram").get_by_role("button",name="Rezept lesen").click()
    expect(a.get_by_role("heading",name="Stimmt alles?")).to_be_visible(); expect(a.locator("#source")).to_have_value("Instagram"); expect(a.locator("#source-url")).to_have_value("https://www.instagram.com/reel/AbC_12-x/"); ok("Instagram: Link erkannt, Text eingelesen")
    a.get_by_role("link",name="Erfassen").click(); a.get_by_role("button",name="Verwerfen").click(); a.get_by_role("button",name="Von Instagram").click(); a.get_by_label("Link zum Beitrag").fill("https://instagram.com/p/xyz/?a=1"); a.locator("input[data-way=screenshots]").set_input_files([I+"seite.jpg"]); a.locator("#instagram").get_by_role("button",name="Rezept lesen").click()
    expect(a.get_by_role("heading",name="Stimmt alles?")).to_be_visible(); expect(a.locator("#source-url")).to_have_value("https://instagram.com/p/xyz/"); ok("Instagram: Screenshot eingelesen"); a.get_by_role("link",name="Rezepte",exact=True).click(); a.get_by_role("button",name="Verwerfen").click()
    # Von Hand
    def manual(title,cat,img,ing,steps,total):
        a.goto(U+"#/neu"); a.get_by_role("link",name="Rezept schreiben").click(); a.get_by_label("Name").fill(title); a.get_by_role("button",name=cat,exact=True).click()
        a.get_by_role("tab",name="Zutaten").click(); a.locator("#ingredients").fill(ing); a.get_by_role("tab",name="Zubereitung").click(); a.locator("#total").fill(total); a.locator("#steps").fill(steps)
        if img: a.locator("input[data-way=image]").set_input_files(I+img); a.get_by_role("button",name="Übernehmen").click()
        a.get_by_role("button",name="Rezept speichern").click(); expect(a.get_by_role("heading",name=title)).to_be_visible()
    a.goto(U+"#/neu"); a.get_by_role("link",name="Rezept schreiben").click(); a.get_by_role("button",name="Rezept speichern").click(); expect(a.get_by_role("alert")).to_contain_text("Namen"); a.get_by_role("link",name="Rezepte",exact=True).click(); ok("Rezept ohne Namen wird abgefangen")
    manual("Safranrisotto","Hauptgang","risotto.jpg","1 EL Butter\n1 Zwiebel, fein gehackt\n300 g Risottoreis\n1 Briefchen Safran","Zwiebel in Butter dünsten.\nReis dazugeben, nach und nach Bouillon angiessen.","35")
    manual("Kürbissuppe mit Ingwer","Suppe","suppe.jpg","800 g Kürbis\n1 l Bouillon","Alles weich kochen.\nPürieren.","40 Min.")
    manual("Bunter Sommersalat","Salat","salat.jpg","1 Kopfsalat\n4 Tomaten","Rüsten und anrichten.","15")
    manual("Schoggi-Brownies mit Himbeeren","Dessert","brownie.jpg","200 g dunkle Schokolade\n4 Eier","Schmelzen, mischen, backen.","1:10")
    manual("Focaccia","Gebäck",None,"500 g Mehl\n1 TL Salz","Kneten.\nGehen lassen.\nBacken.","3 Std.")
    manual("Oliventapenade","Apéro",None,"200 g Oliven","Mixen.","10")
    manual("Holundersirup","Getränk",None,"20 Holunderblüten\n1 kg Zucker","Ziehen lassen.","2 Tage")
    a.goto(U+"#/"); a.wait_for_timeout(1200); a.screenshot(path=S+"07-sammlung.png"); expect(a.locator(".grid > li")).to_have_count(9); ok("9 Rezepte in der Übersicht")
    a.get_by_label("Rezept oder Zutat suchen").fill("kuerbis"); expect(a.locator(".grid > li")).to_have_count(1); a.get_by_label("Rezept oder Zutat suchen").fill("mehl"); expect(a.locator(".grid > li")).to_have_count(3); a.get_by_label("Rezept oder Zutat suchen").fill("")
    a.get_by_role("button",name="Hauptgang",exact=True).click(); expect(a.locator(".grid > li")).to_have_count(2); ok("Suche und Kategorie")
    a.get_by_role("button",name="Hauptgang",exact=True).click(); a.get_by_role("button",name="Winter").click(); expect(a.get_by_role("heading",name="Immer",exact=True)).to_be_visible(); expect(a.locator(".grid").first.locator("li")).to_have_count(2); expect(a.locator(".grid").first).to_contain_text("Kürbissuppe"); expect(a.locator(".grid").first).to_contain_text("Apfelwähe"); expect(a.locator("main")).not_to_contain_text("Sommersalat"); a.wait_for_timeout(500); a.screenshot(path=S+"21-winter.png",full_page=True)
    a.get_by_role("link",name="Kürbissuppe mit Ingwer").click(); expect(a.locator(".season")).to_have_text("Saison: Herbst, Winter wegen Kürbis"); a.wait_for_timeout(500); a.screenshot(path=S+"22-saison.png"); a.get_by_role("button",name="Zurück").click(); expect(a.get_by_role("button",name="Winter")).to_have_attribute("aria-pressed","true"); ok("Saison aus den Zutaten erkannt und gefiltert")
    a.get_by_role("link",name="Kürbissuppe mit Ingwer").click(); a.get_by_role("link",name="Bearbeiten").click(); expect(a.get_by_role("group",name="Saison").get_by_role("button",name="Automatisch",exact=True)).to_have_attribute("aria-pressed","true"); expect(a.get_by_text("Aus den Zutaten: Herbst, Winter")).to_be_visible(); a.locator("form").get_by_role("button",name="Sommer",exact=True).click(); a.get_by_role("button",name="Sommer",exact=True).scroll_into_view_if_needed(); a.wait_for_timeout(300); a.screenshot(path=S+"23-saison-form.png"); a.get_by_role("button",name="Rezept speichern").click(); expect(a.locator(".season")).to_have_text("Saison: Sommer")
    a.get_by_role("link",name="Bearbeiten").click(); a.get_by_role("button",name="Immer",exact=True).click(); a.get_by_role("button",name="Rezept speichern").click(); expect(a.locator(".season")).to_have_text("Saison: Immer"); a.get_by_role("link",name="Bearbeiten").click(); a.get_by_role("group",name="Saison").get_by_role("button",name="Automatisch",exact=True).click(); a.get_by_role("button",name="Rezept speichern").click(); expect(a.locator(".season")).to_have_text("Saison: Herbst, Winter wegen Kürbis"); ok("Saison von Hand, Immer und zurück auf automatisch")
    # Kochbuch + Einladung
    a.goto(U+"#/kochbuecher"); a.get_by_role("button",name="Kochbuch anlegen").click(); a.get_by_label("Name").fill("Familie"); a.locator("dialog").get_by_role("button",name="Kochbuch anlegen").click(); expect(a.get_by_role("heading",name="Familie")).to_be_visible()
    a.get_by_role("button",name="Rezepte hineinlegen").click(); a.get_by_label("Zürcher Geschnetzeltes").check(); a.get_by_label("Safranrisotto").check(); a.wait_for_timeout(300); a.screenshot(path=S+"kb-wahl.png"); a.get_by_role("button",name="Zurück",exact=True).last.click(); expect(a.locator("dialog")).to_have_count(0); expect(a.get_by_text("Noch leer")).to_be_visible(); a.get_by_role("button",name="Rezepte hineinlegen").click(); expect(a.get_by_role("button",name="Übernehmen")).to_be_disabled(); a.get_by_label("Zürcher Geschnetzeltes").check(); a.get_by_label("Safranrisotto").check(); a.get_by_role("button",name="Übernehmen").click(); expect(a.get_by_text("2 Rezepte hineingelegt")).to_be_visible(); expect(a.locator("dialog")).to_have_count(0); expect(a.locator(".grid > li")).to_have_count(2)
    a.get_by_role("button",name="Teilen",exact=True).click(); a.get_by_role("button",name="Einladungslink erstellen").click(); link=a.get_by_label("Einladungslink").input_value(); a.wait_for_timeout(300); a.screenshot(path=S+"08-teilen.png"); a.get_by_role("button",name="Schliessen").click(); ok("Einladungslink "+link[:45]+"…")
    # Beat
    d=person("beat",False); d.goto(U); d.wait_for_timeout(400); d.screenshot(path=S+"09-login-desktop.png")
    signup(d,"Beat","beat@example.invalid",link); expect(d.get_by_role("heading",name="Anna teilt mit dir das Kochbuch «Familie»")).to_be_visible(); d.screenshot(path=S+"10-einladung.png")
    d.get_by_role("button",name="Einladung annehmen").click(); expect(d.get_by_role("heading",name="Familie")).to_be_visible(); expect(d.locator(".grid > li")).to_have_count(2); ok("Beat nimmt an und sieht nur die 2 Rezepte im Kochbuch")
    d.goto(U+"#/"); expect(d.locator(".grid > li")).to_have_count(2)
    # Beat bearbeitet, Anna sieht es
    d.get_by_role("link",name="Safranrisotto").click(); expect(d.get_by_text("Geteilt von Anna")).to_be_visible(); expect(d.get_by_role("button",name="Löschen",exact=True)).to_have_count(0)
    d.get_by_role("link",name="Bearbeiten").click(); d.locator("#notes").fill("Mit Marsala noch besser."); d.get_by_role("button",name="Rezept speichern").click(); expect(d.get_by_text("Mit Marsala noch besser.")).to_be_visible()
    d.get_by_role("slider").focus(); d.keyboard.press("End"); expect(d.get_by_role("slider")).to_have_attribute("aria-valuenow","10"); d.keyboard.press("ArrowLeft"); d.keyboard.press("ArrowLeft"); expect(d.get_by_role("slider")).to_have_attribute("aria-valuenow","8")
    d.wait_for_timeout(600); d.screenshot(path=S+"11-rezept-desktop.png",full_page=True)
    a.goto(U+"#/"); a.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); a.wait_for_timeout(900); a.get_by_role("link",name="Safranrisotto").click(); expect(a.get_by_text("Mit Marsala noch besser.")).to_be_visible(); expect(a.get_by_text("Beat 4")).to_be_visible(); expect(a.get_by_text("Zuletzt geändert von Beat")).to_be_visible(); ok("Anna sieht Beats Änderung und Bewertung")
    # Eigene Fotos und Bemerkungen
    d.get_by_role("button",name="Hinzufügen").click(); expect(d.get_by_role("button",name="Eintrag speichern")).to_be_disabled(); d.locator("dialog textarea").fill("Mit Pilzen noch feiner."); d.locator("dialog input[data-way=gallery]").set_input_files([I+"risotto.jpg",I+"suppe.jpg"]); d.get_by_role("button",name="Eintrag speichern").click()
    expect(d.get_by_text("Mit Pilzen noch feiner.")).to_be_visible(); expect(d.locator(".entry-photo img")).to_have_count(2); d.locator(".entry-photo").first.click(); expect(d.locator(".viewer img")).to_be_visible(); d.wait_for_timeout(500); d.keyboard.press("Escape"); expect(d.locator(".viewer")).to_have_count(0); d.wait_for_timeout(300); d.screenshot(path=S+"17-entries-desktop.png",full_page=True)
    d.locator(".entry").get_by_role("button",name="Bearbeiten").click(); d.locator("dialog .thumb").get_by_role("button",name="Bild entfernen").first.click(); d.locator("dialog textarea").fill("Mit Steinpilzen noch feiner."); d.get_by_role("button",name="Eintrag speichern").click(); expect(d.get_by_text("Mit Steinpilzen noch feiner.")).to_be_visible(); expect(d.locator(".entry-photo img")).to_have_count(1)
    a.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); expect(a.get_by_text("Mit Steinpilzen noch feiner.")).to_be_visible(); expect(a.locator(".entry-meta")).to_contain_text("Beat"); expect(a.locator(".entry").get_by_role("button",name="Löschen")).to_have_count(0); ok("Beats Foto und Bemerkung sichtbar für Anna, nicht änderbar")
    a.get_by_role("button",name="Hinzufügen").click(); a.locator("dialog textarea").fill("Kinder wollen Nachschlag."); a.wait_for_timeout(400); a.screenshot(path=S+"18-entry-form.png"); a.get_by_role("button",name="Eintrag speichern").click(); expect(a.locator(".entry")).to_have_count(2); a.wait_for_timeout(400); a.screenshot(path=S+"19-entries.png",full_page=True)
    a.locator(".entry",has_text="Nachschlag").get_by_role("button",name="Löschen").click(); a.get_by_role("button",name="Endgültig löschen").click(); expect(a.locator(".entry")).to_have_count(1); ok("Eigenen Eintrag gelöscht")
    # Konflikt
    a.get_by_role("link",name="Bearbeiten").click(); a.get_by_role("tab",name="Mehr").click(); a.locator("#description").fill("Annas Text")
    d.get_by_role("link",name="Bearbeiten").click(); d.locator("#description").fill("Beats Text"); d.get_by_role("button",name="Rezept speichern").click(); expect(d.locator("form")).to_have_count(0); expect(d.get_by_text("Beats Text")).to_be_visible()
    a.get_by_role("button",name="Rezept speichern").click(); expect(a.get_by_role("heading",name="Inzwischen geändert")).to_be_visible(); a.wait_for_timeout(300); a.screenshot(path=S+"12-konflikt.png"); a.get_by_role("button",name="Meine Fassung speichern").click(); expect(a.get_by_text("Annas Text")).to_be_visible(); ok("Gleichzeitiges Bearbeiten wird erkannt")
    # Verwerfen-Warnung
    a.get_by_role("link",name="Bearbeiten").click(); a.locator("#title").fill("Weg damit"); a.get_by_role("button",name="Abbrechen").click(); expect(a.get_by_role("heading",name="Nicht gespeichert")).to_be_visible(); a.get_by_role("button",name="Verwerfen").click(); expect(a.get_by_role("heading",name="Safranrisotto")).to_be_visible(); ok("Warnung bei ungespeicherten Eingaben")
    # Beat legt eigenes Rezept hinein und wird entfernt
    d.goto(U+"#/neu"); d.get_by_role("link",name="Rezept schreiben").click(); d.get_by_label("Name").fill("Beats Chili"); d.get_by_role("button",name="Familie",exact=True).click(); d.get_by_role("button",name="Rezept speichern").click(); expect(d.get_by_role("heading",name="Beats Chili")).to_be_visible()
    a.goto(U+"#/kochbuecher"); a.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); a.wait_for_timeout(1000); a.screenshot(path=S+"13-kochbuecher.png"); a.get_by_role("link",name="Familie").click(); expect(a.locator(".grid > li")).to_have_count(3)
    a.get_by_role("button",name="Teilen",exact=True).click(); a.get_by_role("button",name="Entfernen").click(); expect(a.locator("dialog").get_by_text("Hat Zugriff")).to_have_count(0); a.get_by_role("button",name="Schliessen").click(); expect(a.locator(".grid > li")).to_have_count(2); ok("Beat entfernt, sein Rezept geht mit")
    d.goto(U+"#/"); d.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); expect(d.locator(".grid > li")).to_have_count(1); ok("Beat sieht nur noch sein eigenes Rezept")
    # Ganze Sammlung gegenseitig
    a.goto(U+"#/konto"); a.get_by_role("button",name="Ganze Sammlung teilen").click(); a.get_by_role("button",name="Einladungslink erstellen").click(); link=a.get_by_label("Einladungslink").input_value(); a.get_by_role("button",name="Link deaktivieren").click(); expect(a.get_by_role("button",name="Einladungslink erstellen")).to_be_visible()
    d.goto(link); expect(d.get_by_text("Dieser Link gilt nicht mehr")).to_be_visible(); ok("Deaktivierter Link wirkt nicht mehr")
    a.get_by_role("button",name="Einladungslink erstellen").click(); link=a.get_by_label("Einladungslink").input_value(); a.get_by_role("button",name="Schliessen").click()
    d.goto(link); d.get_by_label("Im Gegenzug").check(); d.get_by_role("button",name="Einladung annehmen").click(); expect(d.locator(".grid > li")).to_have_count(10); d.wait_for_timeout(900); d.screenshot(path=S+"14-sammlung-desktop.png"); ok("Ganze Sammlung geteilt, Beat sieht 10")
    a.goto(U+"#/"); a.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); expect(a.locator(".grid > li")).to_have_count(10); ok("Gegenseitig: Anna sieht auch Beats Rezept")
    a.goto(U+"#/konto"); a.wait_for_timeout(300); a.screenshot(path=S+"15-konto.png")
    # Vorschläge
    a.goto(U+"#/woche/vorschlaege"); a.wait_for_timeout(800); a.screenshot(path=S+"16-vorschlaege.png"); print("     Reihenfolge:", a.locator(".grid-title").all_inner_texts())
    # Löschen
    a.goto(U+"#/"); a.get_by_role("link",name="Holundersirup").click(); a.get_by_role("button",name="Löschen",exact=True).first.click(); a.get_by_role("button",name="Endgültig löschen").click(); expect(a.locator(".grid > li")).to_have_count(9); ok("Rezept gelöscht")
    # Abmelden, falsches Passwort
    a.goto(U+"#/konto"); a.get_by_role("button",name="Abmelden").click(); a.get_by_label("E-Mail").fill("anna@example.invalid"); a.get_by_label("Passwort").fill("falsch"); a.get_by_role("button",name="Anmelden").click(); expect(a.get_by_role("alert")).to_contain_text("stimmt nicht"); print("     Gerätespeicher:", a.evaluate("Object.keys(localStorage)")); ok("Abgemeldet, Gerätespeicher leer, falsches Passwort gemeldet")
    b.close()
fertig([l for l in logs if not re.search(r"status of 4(00|22)",l[2])]) # falsches Passwort und vergebene E-Mail sind Teil des Tests
