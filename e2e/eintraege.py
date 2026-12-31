import json,subprocess,re
from umgebung import *
logs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=["--no-sandbox"]); logs=[]
    c=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True,has_touch=True,locale="de-CH",permissions=["clipboard-read","clipboard-write"],accept_downloads=True)
    a=c.new_page(); a.set_default_timeout(9000); a.on("pageerror",lambda e:logs.append(str(e))); a.on("console",lambda m:logs.append(m.text) if m.type=="error" else None)
    a.goto(U); a.get_by_label("E-Mail").fill("anna@example.invalid"); a.get_by_label("Passwort").fill("Test-1234!"); a.get_by_role("button",name="Anmelden").click(); a.wait_for_selector(".grid")
    def manual(title,cats,ing,steps,notes="",srv=""):
        a.goto(U+"#/neu"); a.get_by_role("link",name="Rezept schreiben").click(); a.get_by_label("Name").fill(title)
        for x in cats: a.get_by_role("button",name=x,exact=True).click()
        a.get_by_role("tab",name="Zutaten").click(); a.locator("#ingredients").fill(ing); a.get_by_role("tab",name="Zubereitung").click(); a.locator("#steps").fill(steps); a.get_by_role("tab",name="Mehr").click(); a.locator("#notes").fill(notes)
        a.get_by_role("button",name="Rezept speichern").click(); expect(a.get_by_role("heading",name=title[:20])).to_be_visible()
    if a.get_by_text("Weihnachtsmenü").count()==0:
        manual("Grosses Weihnachtsmenü mit geschmortem Kalbsbraten, glasierten Marroni und Rotkraut nach Grossmutters Art",["Hauptgang","Vorspeise"],
          "Braten:\n1.5 kg Kalbsbraten\n2 EL Bratbutter\n⅓ TL Pfeffer 🌶️\n1⅔ TL Salz\n3 Zwiebeln, fein gehackt\n2 Knoblauchzehen, gepresst\n5 dl kräftiger Rotwein, zum Beispiel ein Merlot aus dem Tessin\nMarroni:\n500 g Marroni\n50 g Zucker\nRotkraut:\n1 Rotkohl\n2 Äpfel, in feinen Scheiben\n1 dl Rotwein\n"+"\n".join(f"{n} EL Gewürz Nummer {n}" for n in range(1,36)),
          "\n".join(["Braten:"]+["Den Braten eine Stunde vor dem Anbraten aus dem Kühlschrank nehmen, trocken tupfen und rundum kräftig mit Salz und Pfeffer einreiben. Bratbutter in der Casserole erhitzen und das Fleisch darin auf allen Seiten goldbraun anbraten, danach herausnehmen und zugedeckt ruhen lassen."]*9+["Rotkraut:"]+["Rotkohl fein hobeln, mit den Äpfeln mischen und im Rotwein weich schmoren. "*8]*3),
          "Schmeckt aufgewärmt noch besser. 😋\n\nReste lassen sich einfrieren.")
        manual("Spargelrisotto",["Hauptgang"],"500 g grüne Spargeln\n300 g Risottoreis\n1 Zwiebel\n1 dl Weisswein\n8 dl Gemüsebouillon\n40 g Butter\n60 g Parmesan, frisch gerieben","Dünsten.\nRühren.\nAnrichten.")
        ok("Lange Testrezepte erfasst")
    a.goto(U+"#/"); a.wait_for_timeout(900); a.screenshot(path=S+"n01-lib.png"); n=a.locator(".grid > li").count()
    # 1. Alle teilen
    a.get_by_role("button",name="Alle teilen").click(); expect(a.get_by_role("heading",name="Ganze Sammlung teilen")).to_be_visible(); a.wait_for_timeout(300); a.screenshot(path=S+"n02-teilen.png"); a.get_by_role("button",name="Schliessen").click(); ok("Alle teilen")
    # 2. PDF
    a.get_by_role("button",name="Als PDF").click(); a.wait_for_timeout(300); a.screenshot(path=S+"n03-pdf.png"); expect(a.locator("dialog")).to_contain_text(f"{n} Rezepte"); a.get_by_label("Titel").fill("Annas Küche"); a.get_by_role("button",name="PDF erstellen").click()
    expect(a.get_by_role("link",name="PDF speichern")).to_be_visible(timeout=60000); print("    ",a.locator("dialog p").first.inner_text()); expect(a.locator("dialog .note")).to_have_count(0); a.wait_for_timeout(200); a.screenshot(path=S+"n04-pdf-fertig.png")
    with a.expect_download() as d: a.get_by_role("link",name="PDF speichern").click()
    d.value.save_as(TMP+"kochbuch.pdf"); ok("PDF gespeichert als "+d.value.suggested_filename); a.get_by_role("button",name="Schliessen").click()
    # 3. Einkaufsliste
    a.get_by_role("link",name="Einkaufsliste").click(); expect(a.get_by_role("heading",name="Die Einkaufsliste ist leer")).to_be_visible(); a.get_by_role("link",name="Rezepte wählen").click(); expect(a.get_by_role("heading",name="Was kochst du?")).to_be_visible(); expect(a.get_by_role("button",name="Zur Liste")).to_be_disabled()
    for t in ("Spargelrisotto","Safranrisotto","Zürcher Geschnetzeltes"): a.locator(".grid-pick",has_text=t).click()
    a.get_by_label("Rezept oder Zutat suchen").fill("waehe"); a.locator(".grid-pick",has_text="Apfelwähe").click(); a.get_by_label("Rezept oder Zutat suchen").fill(""); expect(a.locator(".pick-count")).to_have_text("4 gewählt")
    a.wait_for_timeout(500); a.screenshot(path=S+"n05-wahl.png"); a.get_by_role("button",name="Zur Liste").click(); expect(a.get_by_role("heading",name="Einkaufsliste")).to_be_visible(); a.wait_for_timeout(300); a.screenshot(path=S+"n06-liste.png",full_page=True)
    print(a.locator(".buy").all_inner_texts()); 
    a.get_by_role("button",name="Zürcher Geschnetzeltes: mehr").click(); a.get_by_label(re.compile("^Butter")).check(); a.get_by_label("Weiteres für den Einkauf").fill("Servietten"); a.get_by_role("button",name="Hinzufügen").click(); expect(a.get_by_label("Servietten",exact=True)).to_be_visible()
    a.reload(); a.wait_for_selector(".buy"); expect(a.get_by_label(re.compile("^Butter"))).to_be_checked(); expect(a.locator(".shop-recipes")).not_to_have_attribute("open",""); ok("Liste übersteht Neuladen, Haken bleibt")
    a.wait_for_timeout(300); a.screenshot(path=S+"n07-liste2.png")
    a.locator(".shop-recipes summary").click(); a.get_by_role("button",name="Safranrisotto entfernen").click(); expect(a.get_by_label(re.compile("^Butter"))).not_to_be_checked(); ok("Andere Menge: Haken fällt weg")
    a.evaluate("navigator.share=undefined"); a.get_by_role("button",name="Liste verschicken").click(); a.wait_for_timeout(200); print(a.evaluate("navigator.clipboard.readText()")); 
    a.get_by_role("link",name="Rezepte ändern").click(); expect(a.locator(".pick-count")).to_have_text("3 gewählt"); a.get_by_role("button",name="Abbrechen").click(); expect(a.get_by_role("heading",name="Einkaufsliste")).to_be_visible()
    a.goto(U+"#/"); a.get_by_role("link",name="Kürbissuppe mit Ingwer").click(); a.get_by_role("button",name="Auf die Einkaufsliste").click(); expect(a.get_by_role("link",name="Zur Einkaufsliste")).to_be_visible(); a.get_by_role("link",name="Zur Einkaufsliste").scroll_into_view_if_needed(); a.wait_for_timeout(300); a.screenshot(path=S+"n08-rezept.png"); a.get_by_role("link",name="Zur Einkaufsliste").click(); expect(a.locator(".shop-recipes li")).to_have_count(4); expect(a.locator(".nav-count")).to_contain_text(re.search(r"Noch (\d+) von",a.locator(".lead").inner_text()).group(1)); a.screenshot(path=S+"n09-zaehler.png"); k=a.locator(".nav-count").inner_text(); a.locator(".buy input:not(:checked)").first.check(); expect(a.locator(".nav-count")).not_to_have_text(k); ok("Vom Rezept auf die Liste, der Zähler in der Leiste stimmt")
    # Kochbuch
    a.goto(U+"#/kochbuecher"); a.get_by_role("link",name="Familie").click(); a.wait_for_timeout(500); a.screenshot(path=S+"n09-buch.png"); a.locator("main").get_by_role("button",name="Als PDF").click(); expect(a.get_by_label("Titel")).to_have_value("Familie"); a.get_by_label("Mit Fotos").uncheck(); a.get_by_role("button",name="PDF erstellen").click()
    with a.expect_download() as d: a.get_by_role("link",name="PDF speichern").click(timeout=30000)
    d.value.save_as(TMP+"familie.pdf"); a.get_by_role("button",name="Schliessen").click(); ok("PDF aus Kochbuch ohne Fotos")
    # Überlauf und Desktop
    st=c.storage_state()
    for w,h,dark in ((320,640,False),(390,844,True),(820,1100,False),(1280,860,False)):
        x=b.new_context(viewport={"width":w,"height":h},storage_state=st,color_scheme="dark" if dark else "light"); g=x.new_page(); 
        for path,nm in (("#/","lib"),("#/?wahl=1","wahl"),("#/einkauf","liste")):
            g.goto("about:blank"); g.goto(U+path); g.wait_for_timeout(900); g.screenshot(path=f"{S}n-{w}{'d' if dark else ''}-{nm}.png"); o=g.evaluate("document.documentElement.scrollWidth-innerWidth"); 
            if o>0: print("ÜBERLAUF",w,nm,o)
        x.close()
    a.goto(U+"#/einkauf"); a.get_by_role("button",name="Liste leeren").click(); a.locator("dialog").get_by_role("button",name="Liste leeren").click(); expect(a.get_by_text("Die Einkaufsliste ist leer")).to_be_visible(); ok("Liste geleert")
    a.goto(U+"#/"); a.get_by_role("link",name="Einkaufsliste").click(); a.get_by_role("link",name="Rezepte wählen").click(); a.locator(".grid-pick").first.click(); a.get_by_role("button",name="Zur Liste").click(); a.goto(U+"#/konto"); a.get_by_role("button",name="Abmelden").click(); a.wait_for_selector("form"); assert a.evaluate("localStorage.getItem('casserole.plan')") is None; ok("Abmelden löscht die Liste")
    b.close(); fertig(logs)
