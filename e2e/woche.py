import re
from umgebung import *
from datetime import date,timedelta
logs=[]
SHAKE="""async()=>{for(let i=0;i<60;i++){const e=new Event('devicemotion');e.accelerationIncludingGravity={x:25*Math.sin(i*16/1000*4*2*Math.PI),y:0,z:9.8};window.dispatchEvent(e);await new Promise(r=>setTimeout(r,16))}}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=["--no-sandbox"])
    c=b.new_context(viewport={"width":390,"height":740},device_scale_factor=2,is_mobile=True,has_touch=True,locale="de-CH"); c.add_init_script("delete DeviceMotionEvent.requestPermission"); a=c.new_page(); a.set_default_timeout(8000)
    a.on("pageerror",lambda e:logs.append(str(e))); a.on("console",lambda m:logs.append(m.text) if m.type=="error" and "WebSocket" not in m.text else None)
    # Mittwoch fixieren
    a.clock.install(time=(__import__("datetime").datetime(2026,12,30,10,0))); a.clock.resume()
    a.goto(U); a.get_by_label("E-Mail").fill("anna@example.invalid"); a.get_by_label("Passwort").fill("Test-1234!"); a.get_by_role("button",name="Anmelden").click(); a.wait_for_selector(".grid"); a.wait_for_timeout(700); a.screenshot(path=S+"w01-lib.png")
    n=a.locator(".grid > li").count()
    a.goto(U+"#/woche/vorschlaege"); a.wait_for_selector(".swipe-card"); a.wait_for_timeout(700); a.screenshot(path=S+"w02-deck.png")
    title=lambda: a.locator(".swipe-text h2").inner_text()
    cdp=c.new_cdp_session(a)
    def swipe(dy,shot=None,steps=8):
        bx=a.locator(".swipe-card").last.bounding_box(); x=bx["x"]+bx["width"]/2; y=bx["y"]+bx["height"]/2
        cdp.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":[{"x":x,"y":y}]})
        for i in range(1,steps+1): cdp.send("Input.dispatchTouchEvent",{"type":"touchMove","touchPoints":[{"x":x+i,"y":y+dy*i/steps}]}); a.wait_for_timeout(16)
        if shot: a.wait_for_timeout(250); a.screenshot(path=S+shot)
        cdp.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]}); a.wait_for_timeout(450)
    t1=title(); swipe(-180,"w03-rauf.png"); t2=title(); assert t1!=t2; expect(a.locator(".strip-day").nth(2)).to_have_attribute("aria-label","Mittwoch, "+t1); expect(a.locator(".strip-day[aria-pressed=true]")).to_have_attribute("aria-label","Donnerstag, frei"); ok("Rauf: Mittwoch geplant, Donnerstag ist als Nächstes dran")
    swipe(180,"w04-runter.png"); t3=title(); assert t3!=t2; expect(a.locator(".strip-day .photo")).to_have_count(1); ok("Runter: verworfen, nichts geplant")
    swipe(-60,steps=20); assert title()==t3; swipe(20); assert title()==t3; ok("Kurz ziehen: Karte springt zurück")
    # Zur Seite: anderer Tag, dasselbe Rezept
    def seite(dx,shot=None):
        bx=a.locator(".swipe-card").last.bounding_box(); x=bx["x"]+bx["width"]/2; y=bx["y"]+bx["height"]/2; a.mouse.move(x,y); a.mouse.down()
        for i in range(1,9): a.mouse.move(x+dx*i/8,y+3*i/8); a.wait_for_timeout(12)
        if shot: a.screenshot(path=S+shot)
        a.mouse.up(); a.wait_for_timeout(350)
    tag=lambda: a.locator(".strip-day[aria-pressed=true]").get_attribute("aria-label").split(",")[0]
    seite(-140,"w04b-seite.png"); assert (tag(),title())==("Freitag",t3),(tag(),title()); seite(140); assert tag()=="Donnerstag"; seite(140); assert tag()=="Mittwoch"; seite(140); assert tag()=="Mittwoch"; a.screenshot(path=S+"w04c-heute.png")
    for d in ("Donnerstag","Freitag","Samstag","Sonntag"): seite(-140); assert tag()==d and title()==t3
    seite(-140); assert tag()=="Montag" and "w=2027-01-04" in a.url,(tag(),a.url); a.keyboard.press("ArrowLeft"); a.wait_for_timeout(200); assert tag()=="Sonntag" and "w=2026-12-28" in a.url; seite(-25); assert tag()=="Sonntag"
    for _ in range(3): seite(140)
    assert tag()=="Donnerstag"; ok("Zur Seite: nächster und voriger Tag, auch über das Wochenende, nicht vor heute")
    a.get_by_role("button",name="Rückgängig").click(); assert title()==t2; a.get_by_role("button",name="Rückgängig").click(); assert title()==t1; expect(a.locator(".strip-day .photo")).to_have_count(0); ok("Rückgängig")
    a.locator(".swipe-card").last.tap(); expect(a.get_by_role("heading",name=t1)).to_be_visible(); expect(a.locator(".recipe")).to_be_visible(); a.get_by_role("button",name="Zurück").click(); a.wait_for_selector(".swipe-card"); assert title()==t1; ok("Antippen öffnet, Zurück bringt dieselbe Karte")
    a.get_by_role("button",name=re.compile("^Freitag")).click(); expect(a.get_by_role("button",name="Für Freitag einplanen")).to_be_visible(); a.get_by_role("button",name="Für Freitag einplanen").click(); a.wait_for_timeout(350); expect(a.get_by_role("button",name=re.compile("^Freitag"))).to_have_attribute("aria-label","Freitag, "+t1); expect(a.locator(".strip-day[aria-pressed=true]")).to_have_attribute("aria-label","Mittwoch, frei"); ok("Tag selbst gewählt")
    expect(a.locator(".strip-day").nth(1)).to_be_disabled(); DIESE=[t1]
    for _ in range(4): DIESE.append(title()); swipe(-180)
    expect(a.get_by_role("heading",name="Diese Woche ist voll geplant")).to_be_visible(); expect(a.locator(".strip-day .photo")).to_have_count(5); expect(a.locator(".swipe-card")).to_have_count(0); a.wait_for_timeout(300); a.screenshot(path=S+"w05-voll.png")
    a.get_by_role("button",name="Rückgängig").click(); expect(a.locator(".strip-day .photo")).to_have_count(4); swipe(-180); expect(a.get_by_role("heading",name="Diese Woche ist voll geplant")).to_be_visible()
    a.get_by_role("button",name=re.compile("^Freitag")).click(); expect(a.get_by_role("button",name="Für Freitag einplanen")).to_be_visible(); a.get_by_role("link",name="Rezepte",exact=True).click(); a.get_by_role("link",name="Wochenplaner",exact=True).click(); a.get_by_role("link",name="Vorschläge",exact=True).click(); expect(a.get_by_role("heading",name="Diese Woche ist voll geplant")).to_be_visible(); ok("Volle Woche bleibt stehen, Tag ersetzen und rückgängig gehen")
    a.get_by_role("button",name="Nächste Woche planen").click(); expect(a.locator(".strip-day .photo")).to_have_count(0); expect(a.locator(".strip-day[aria-pressed=true]")).to_have_attribute("aria-label","Montag, frei"); assert title()==DIESE[0] or title() in DIESE,title(); ok("Nächste Woche nur von Hand")
    a.get_by_role("button",name="Woche davor").click(); expect(a.locator(".strip-day .photo")).to_have_count(5); a.get_by_role("button",name="Woche danach").click(); expect(a.locator(".strip-day .photo")).to_have_count(0); ok("Zwischen den Wochen blättern")
    a.get_by_label("Gang",exact=True).select_option("hauptgang"); a.wait_for_timeout(200); k=0
    while a.locator(".swipe-card").count() and k<15: swipe(180); k+=1
    expect(a.get_by_text("Das waren alle")).to_be_visible(); a.screenshot(path=S+"w06-ende.png"); a.get_by_role("button",name="Nochmal von Anfang").click(); a.wait_for_timeout(200); print("     Hauptgänge übrig:",k)
    # Wochenplan
    a.get_by_role("link",name="Wochenplaner",exact=True).click(); expect(a.get_by_role("heading",name="Diese Woche")).to_be_visible(); expect(a.locator(".week-recipe")).to_have_count(5); a.wait_for_timeout(500); a.screenshot(path=S+"w07-woche.png",full_page=True)
    a.get_by_role("button",name="Montag: Rezept wählen").click(); a.locator("dialog").get_by_label("Rezept oder Zutat suchen").fill("kuerbis"); a.wait_for_timeout(400); a.screenshot(path=S+"w08-waehlen.png"); a.locator(".pick-list button").first.click(); expect(a.locator(".week-recipe")).to_have_count(6)
    fr=a.locator(".week > li").nth(4).locator(".grid-title").inner_text(); mi=a.locator(".week > li").nth(2).locator(".grid-title").inner_text()
    a.get_by_role("button",name=re.compile("^Freitag, .*ändern")).click(); a.wait_for_timeout(300); a.screenshot(path=S+"w09-aendern.png"); a.get_by_role("button",name="Auf Mittwoch legen").click(); MI=a.locator(".week > li").nth(2); assert MI.locator(".grid-title").all_inner_texts()==[mi,fr]; expect(a.locator(".week > li").nth(4)).to_contain_text("Rezept wählen"); ok("Verschoben: Mittwoch hat zwei Menüs, Freitag ist frei")
    a.get_by_role("button",name="Mittwoch: weiteres Menü").click(); expect(a.get_by_role("link",name="Vorschläge für Mittwoch")).to_be_visible(); a.locator(".pick-list button",has_text="Holundersirup").or_(a.locator(".pick-list button",has_text="Focaccia")).first.click(); expect(MI.locator(".week-recipe")).to_have_count(3); a.wait_for_timeout(300); a.screenshot(path=S+"mm-plan.png",full_page=True); drei=MI.locator(".grid-title").all_inner_texts(); a.reload(); a.wait_for_selector(".week"); a.wait_for_timeout(800); assert MI.locator(".grid-title").all_inner_texts()==drei; ok("Drittes Menü dazu, Reihenfolge bleibt nach dem Neuladen")
    a.get_by_role("link",name="Vorschläge",exact=True).click(); expect(a.locator(".strip-day").nth(2)).to_have_attribute("aria-label","Mittwoch, "+", ".join(drei)); expect(a.locator(".strip-count")).to_have_text("3"); a.locator(".strip-day").nth(2).click(); neu=title(); a.get_by_role("button",name="Für Mittwoch einplanen").click(); a.wait_for_timeout(400); expect(a.locator(".strip-count")).to_have_text("4"); a.screenshot(path=S+"mm-vor.png"); a.get_by_role("button",name="Rückgängig").click(); expect(a.locator(".strip-count")).to_have_text("3"); ok("Vorschlag als weiteres Menü, rückgängig nimmt nur dieses weg")
    a.get_by_role("link",name="Plan",exact=True).click(); a.get_by_role("button",name=re.compile("^Mittwoch, "+re.escape(drei[2])+".*ändern")).click(); a.get_by_role("button",name="Aus dem Plan nehmen").click(); expect(MI.locator(".week-recipe")).to_have_count(2); ok("Einzelnes Menü entfernt, die anderen bleiben")
    a.reload(); a.wait_for_selector(".week"); expect(a.locator(".week-recipe")).to_have_count(6); ok("Plan übersteht Neuladen")
    expect(a.get_by_text("Vergangene Tage kommen nicht")).to_be_visible(); a.get_by_role("button",name="Einkaufsliste für die Woche").click(); a.get_by_role("button",name="Durch diese Woche ersetzen").click(); expect(a.get_by_role("heading",name="Einkaufsliste",exact=True)).to_be_visible(); expect(a.locator(".shop-recipes li")).to_have_count(5); ok("Einkaufsliste der Woche, ohne den vergangenen Montag")
    first=a.locator(".buy input").first; first.check(); a.go_back(); a.get_by_role("button",name=re.compile("^Sonntag, .*ändern")).click(); a.get_by_role("button",name="Aus dem Plan nehmen").click(); expect(a.locator(".week-recipe")).to_have_count(5); a.get_by_role("button",name="Einkaufsliste für die Woche").click(); expect(a.locator(".shop-recipes li")).to_have_count(4); ok("Nach Planänderung nachgeführt")
    a.goto(U+"#/woche?w=2027-01-04"); expect(a.get_by_role("heading",name="Nächste Woche")).to_be_visible(); expect(a.get_by_role("button",name="Einkaufsliste für die Woche")).to_be_disabled()
    for d in ("Montag","Dienstag"): a.get_by_role("button",name=d+": Rezept wählen").click(); a.locator(".pick-list button",has_text="Safranrisotto").click()
    a.get_by_role("button",name="Einkaufsliste für die Woche").click(); expect(a.get_by_role("heading",name="Es gibt schon eine Einkaufsliste")).to_be_visible(); a.wait_for_timeout(300); a.screenshot(path=S+"w10-ersetzen.png"); a.get_by_role("button",name="Durch diese Woche ersetzen").click(); expect(a.locator(".shop-recipes li")).to_have_count(1); expect(a.locator(".shop-recipes li")).to_contain_text("8 P"); ok("Zweimal dasselbe Rezept: doppelte Menge")
    # Vom Rezept
    a.goto(U+"#/"); a.get_by_role("link",name="Focaccia").click(); a.get_by_role("button",name="Einplanen").click(); a.wait_for_timeout(300); a.screenshot(path=S+"w11-tag.png"); a.locator(".day-list button").nth(9).click(); a.goto(U+"#/woche?w=2027-01-04"); expect(a.locator(".week > li").nth(4)).to_contain_text("Focaccia"); ok("Vom Rezept aus eingeplant")
    # Schütteln
    a.goto(U+"#/konto"); expect(a.get_by_label("Schütteln")).to_be_checked(); a.evaluate(SHAKE); expect(a.get_by_role("heading",name="Wie wäre es damit?")).to_be_visible(); r1=a.locator(".random .grid-title").inner_text(); expect(a.locator(".random .grid-meta")).to_contain_text("Hauptgang"); a.wait_for_timeout(600); a.screenshot(path=S+"w12-zufall.png")
    a.wait_for_timeout(1500); a.evaluate(SHAKE); a.wait_for_timeout(100); assert a.locator(".random .grid-title").inner_text()!=r1; expect(a.locator("dialog[open]")).to_have_count(1); ok("Schütteln: Hauptgang, nochmals schütteln: ein anderer")
    a.get_by_role("button",name="Einplanen").click(); expect(a.get_by_role("heading",name="Wann kochst du es?")).to_be_visible(); a.locator(".day-list button").nth(12).click(); expect(a.locator("dialog[open]")).to_have_count(0)
    a.get_by_label("Schütteln").uncheck(); a.wait_for_timeout(1500); a.evaluate(SHAKE); expect(a.locator("dialog[open]")).to_have_count(0); ok("Schütteln ausgeschaltet")
    a.get_by_label("Schütteln").check(); a.wait_for_timeout(1500); a.goto(U+"#/woche/vorschlaege"); a.wait_for_timeout(400); assert a.get_by_role("button",name="Zufälliger Hauptgang").count()==0; a.evaluate(SHAKE); expect(a.locator(".random")).to_be_visible(); a.locator(".random").click(); expect(a.locator(".recipe")).to_be_visible(); ok("Kein Würfel mehr, Schütteln und öffnen")
    st=c.storage_state()
    # iPhone nachgebildet
    x=b.new_context(viewport={"width":390,"height":664},is_mobile=True,has_touch=True); x.add_init_script("window.__asks=0;window.__grant='prompt';window.addEventListener('click',()=>{window.__tap=true;setTimeout(()=>window.__tap=false,50)},true);DeviceMotionEvent.requestPermission=()=>{window.__asks++;return window.__grant==='granted'||window.__tap?Promise.resolve(window.__answer??'granted'):Promise.reject(new Error('gesture'))}"); g=x.new_page(); g.set_default_timeout(8000); g.on("pageerror",lambda e:logs.append("ios "+str(e)))
    g.goto(U); g.get_by_label("E-Mail").fill("anna@example.invalid"); g.get_by_label("Passwort").fill("Test-1234!"); g.get_by_role("button",name="Anmelden").click(); g.wait_for_selector(".grid"); assert g.evaluate("__asks")==0; g.wait_for_timeout(500); g.screenshot(path=S+"w14-hinweis.png"); expect(g.locator(".shake-hint")).to_be_visible(); g.goto(U+"#/konto"); expect(g.get_by_label("Schütteln")).not_to_be_checked(); g.get_by_label("Schütteln").click(); expect(g.get_by_label("Schütteln")).to_be_checked(); g.wait_for_timeout(200); g.evaluate(SHAKE); expect(g.locator(".random")).to_be_visible(); ok("iPhone: Erlaubnis geholt, Schütteln geht")
    g.reload(); g.wait_for_selector(".account"); g.wait_for_timeout(5200); g.evaluate(SHAKE); expect(g.locator(".random")).to_have_count(0); g.get_by_role("heading",name="Konto").click(); g.wait_for_timeout(300); g.evaluate(SHAKE); expect(g.locator(".random")).to_be_visible(); ok("iPhone nach Neustart: beim ersten Tippen wieder erlaubt")
    g.get_by_role("button",name="Schliessen").click(); g.goto(U+"#/woche/vorschlaege"); g.wait_for_timeout(700); g.screenshot(path=S+"w13-kurz.png"); x.close()
    for w,h,d in ((320,568,False),(390,844,True),(834,1112,False),(1280,800,False),(844,390,False)):
        x=b.new_context(viewport={"width":w,"height":h},storage_state=st,color_scheme="dark" if d else "light"); g=x.new_page()
        for path,nm in (("#/woche/vorschlaege","deck"),("#/woche","woche")):
            g.goto("about:blank"); g.goto(U+path); g.wait_for_timeout(800); g.screenshot(path=f"{S}w-{w}-{nm}.png"); o=g.evaluate("[document.documentElement.scrollWidth-innerWidth,document.documentElement.scrollHeight-innerHeight]")
            if o[0]>0: print("ÜBERLAUF",w,nm,o)
            if nm=="deck": print("     Höhe über Fenster",w,h,o[1])
        x.close()
    a.goto(U+"#/konto"); a.get_by_role("button",name="Abmelden").click(); a.wait_for_selector("form"); assert a.evaluate("localStorage.getItem('casserole.plan')") is None; ok("Abmelden löscht den Plan")
    b.close(); fertig(logs)
