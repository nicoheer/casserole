import re
from umgebung import *
logs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=["--no-sandbox","--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]); c=b.new_context(viewport={"width":390,"height":740},device_scale_factor=2,permissions=["camera"])
    a=c.new_page(); a.set_default_timeout(9000); a.on("pageerror",lambda e:logs.append(str(e))); a.on("console",lambda m:logs.append(m.text) if m.type=="error" else None)
    D=a.get_by_role("dialog",name="Ausschnitt wählen"); R=a.locator(".crop-frame")
    def knopf(n):
        D.get_by_role("button",name=n,exact=True).click()
        if n!="Zurücksetzen": expect(D).to_have_count(0)
    def zieh(was,dx,dy):
        k=was.bounding_box(); x,y=k["x"]+k["width"]/2,k["y"]+k["height"]/2; a.mouse.move(x,y); a.mouse.down(); a.mouse.move(x+dx/2,y+dy/2); a.mouse.move(x+dx,y+dy); a.mouse.up()
    def ecke(n): return D.get_by_role("button",name=n,exact=True)
    def form(): k=R.bounding_box(); return round(k["width"]/k["height"],2)
    def mass(sel):
        a.wait_for_timeout(500); return a.locator(sel).first.evaluate("async i=>{await i.decode();return [i.naturalWidth,i.naturalHeight]}")
    a.goto(U); a.get_by_role("button",name="Neues Konto erstellen").click(); a.get_by_label("Name").fill("Ivo"); a.get_by_label("E-Mail").fill("ivo@example.invalid"); a.get_by_label("Passwort").fill("Test-1234!"); a.get_by_role("button",name="Konto erstellen").click(); a.wait_for_selector(".nav")
    # Rezeptbild: öffnet sich von selbst, feste Form
    a.goto(U+"#/neu"); a.locator("a.way-row").click(); a.get_by_label("Name",exact=True).fill("Suppe"); a.locator("[data-way=image]").set_input_files(I+"suppe.jpg"); expect(R).to_be_visible(); a.wait_for_timeout(300); a.screenshot(path=S+"z-rezept.png"); assert form()==1.33,form(); expect(ecke("Rand oben")).to_have_count(0)
    zieh(ecke("Ecke oben links"),120,20); assert form()==1.33,form(); k=R.bounding_box(); zieh(R,-600,-600); q=R.bounding_box(); s=D.locator("img").bounding_box(); assert abs(q["x"]-s["x"])<3 and abs(q["y"]-s["y"])<3 and abs(q["width"]-k["width"])<1.5,(k,q,s); a.screenshot(path=S+"z-rezept2.png"); knopf("Übernehmen"); w=mass(".form-pot img"); assert w[0]<1000 and abs(w[0]/w[1]-4/3)<.02,w; ok("Rezeptbild: Ausschnitt gezogen und verschoben, die Form bleibt")
    a.get_by_role("button",name="Bild ändern").click(); a.wait_for_timeout(300); a.screenshot(path=S+"z-menu.png"); a.get_by_role("button",name="Ausschnitt ändern").click(); expect(R).to_be_visible(); assert abs(R.bounding_box()["width"]-q["width"])<2; knopf("Zurücksetzen"); assert R.bounding_box()["width"]>q["width"]+50; knopf("Abbrechen"); assert mass(".form-pot img")==w; ok("Nochmals öffnen: ganzes Foto und bisheriger Ausschnitt, Abbrechen ändert nichts")
    a.get_by_role("button",name="Rezept speichern").click(); expect(a.locator(".recipe-head h1")).to_have_text("Suppe"); g=mass(".recipe-photo img"); assert g==w,(g,w)
    a.get_by_role("link",name="Bearbeiten").click(); a.get_by_role("button",name="Bild ändern").click(); a.get_by_role("button",name="Ausschnitt ändern").click(); R.focus(); ecke("Ecke unten rechts").focus()
    for _ in range(12): a.keyboard.press("ArrowLeft")
    knopf("Übernehmen"); a.get_by_role("button",name="Rezept speichern").click(); expect(a.locator(".recipe-head h1")).to_be_visible(); h=mass(".recipe-photo img"); assert h[0]<g[0]*.85,(h,g); ok("Gespeichertes Bild nachträglich zugeschnitten, mit der Tastatur")
    # Eigene Fotos: freie Form
    a.get_by_role("button",name="Hinzufügen").click(); a.locator("dialog input[data-way=gallery]").set_input_files([I+"waehe.jpg",I+"salat.jpg"]); expect(a.locator(".thumb")).to_have_count(2); a.get_by_role("button",name="Ausschnitt ändern").first.click(); expect(R).to_be_visible(); a.wait_for_timeout(200); a.screenshot(path=S+"z-frei.png"); zieh(ecke("Rand links"),180,0); zieh(ecke("Rand oben"),0,30); knopf("Übernehmen"); a.wait_for_timeout(300); a.screenshot(path=S+"z-eintrag.png"); a.get_by_role("button",name="Eintrag speichern").click(); expect(a.locator(".entry-photo img")).to_have_count(2)
    a.locator(".entry-photo").first.click(); m=mass(".viewer img"); assert m[0]<m[1]*1.2,m; a.keyboard.press("Escape")
    vorher=sql("select photos from recipe_entries"); a.locator(".entry").get_by_role("button",name="Bearbeiten").click(); a.get_by_role("button",name="Ausschnitt ändern").nth(1).click(); expect(R).to_be_visible(); zieh(ecke("Rand rechts"),-150,0); knopf("Übernehmen"); expect(a.locator(".thumb")).to_have_count(2); a.get_by_role("button",name="Eintrag speichern").click(); expect(a.locator("dialog")).to_have_count(0); n=sql("select photos from recipe_entries"); assert n!=vorher and n.count(".jpg")==2,(vorher,n); ok("Eigene Fotos: frei zugeschnitten, auch schon gespeicherte")
    # Zum Lesen: Galerie und Kamera
    a.evaluate("location.hash='#/'"); a.get_by_role("link",name="Erfassen").click(); a.locator("input[data-way=gallery]").set_input_files(I+"seite.jpg"); a.get_by_role("button",name="Ausschnitt ändern").click(); expect(R).to_be_visible(); a.wait_for_timeout(200); a.screenshot(path=S+"z-seite.png"); s=D.locator("img").bounding_box(); u=D.locator(".crop-bar").bounding_box(); assert s["y"]+s["height"]<u["y"] and s["x"]>=0; zieh(ecke("Ecke unten rechts"),-60,-90); knopf("Übernehmen"); assert mass(".thumb img")[0]<1400; a.get_by_role("button",name="Rezept lesen").click(); expect(a.get_by_role("heading",name="Stimmt alles?")).to_be_visible(); ok("Kochbuchseite zugeschnitten und gelesen")
    a.get_by_role("button",name="Bild ändern").click(); a.get_by_role("button",name="Ausschnitt ändern").click(); expect(R).to_be_visible(); a.wait_for_timeout(200); i=D.locator("img").evaluate("i=>[i.naturalWidth,i.naturalHeight]"); assert i[0]>900 and i[1]>900,i; a.screenshot(path=S+"z-gelesen.png"); knopf("Übernehmen"); ok("Erkanntes Gericht: neuer Ausschnitt aus der ganzen Seite")
    a.get_by_role("button",name="Abbrechen").click(); a.get_by_role("button",name="Verwerfen").click(); a.goto(U+"#/neu"); a.wait_for_timeout(300)
    if a.locator(".thumb").count(): a.get_by_role("button",name="Bild entfernen").click()
    a.get_by_role("button",name="Foto aufnehmen").click(); expect(a.get_by_role("button",name="Auslösen")).to_be_enabled(); a.wait_for_timeout(300); a.get_by_role("button",name="Auslösen").click(); a.get_by_role("button",name="Ausschnitt",exact=True).click(); expect(R).to_be_visible(); zieh(ecke("Rand oben"),0,60); knopf("Übernehmen"); a.wait_for_timeout(400); a.screenshot(path=S+"z-kamera.png"); q=a.locator(".camera canvas").evaluate("c=>c.width/c.height"); v=a.locator(".camera video").evaluate("v=>v.videoWidth/v.videoHeight"); assert q>v*1.1,(q,v); a.get_by_role("button",name="Kamera schliessen").click(); expect(a.locator(".thumb")).to_have_count(1); ok("Kamera: Ausschnitt gleich nach dem Auslösen")
    b.close(); fertig(logs)
