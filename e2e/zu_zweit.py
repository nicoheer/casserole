import re,json
from datetime import date,timedelta
from umgebung import *
logs=[]
t=date.today(); mo=t-timedelta(days=t.weekday())+timedelta(days=7); W=U+"#/woche?w="+mo.isoformat(); D=lambda n:(mo+timedelta(days=n)).isoformat()
SEE="document.dispatchEvent(new Event('visibilitychange'))"
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=["--no-sandbox"])
    def person(name,mobile):
        c=b.new_context(viewport={"width":390,"height":800} if mobile else {"width":1280,"height":860},device_scale_factor=2 if mobile else 1,is_mobile=mobile,has_touch=mobile,locale="de-CH"); g=c.new_page(); g.set_default_timeout(9000)
        g.on("pageerror",lambda e:logs.append(name+" "+str(e))); g.on("console",lambda m:logs.append(name+" "+m.text) if m.type=="error" and "WebSocket" not in m.text and "ERR_INTERNET" not in m.text else None); return g
    def signup(g,name,url=U):
        g.goto("about:blank"); g.goto(url); g.wait_for_selector("form"); g.get_by_role("button",name="Neues Konto erstellen").count() and g.get_by_role("button",name="Neues Konto erstellen").click()
        g.get_by_label("Name").fill(name); g.get_by_label("E-Mail").fill(name.lower()+"@example.invalid"); g.get_by_label("Passwort").fill("Test-1234!"); g.get_by_role("button",name="Konto erstellen").click()
    def rec(g,title,ing,cat="Hauptgang"):
        g.goto(U+"#/neu"); g.get_by_role("link",name="Rezept schreiben").click(); g.get_by_label("Name").fill(title); g.get_by_role("button",name=cat,exact=True).click(); g.evaluate("n=>[...document.querySelectorAll(\'[role=tab]\')].find(x=>x.textContent==n).click()","Zutaten"); g.locator("#ingredients").fill(ing); g.evaluate("n=>[...document.querySelectorAll(\'[role=tab]\')].find(x=>x.textContent==n).click()","Zubereitung"); g.locator("#steps").fill("Kochen."); g.get_by_role("button",name="Rezept speichern").click(); expect(g.get_by_role("heading",name=title)).to_be_visible(); return g.url.split("/rezept/")[1]
    def off(g): g.context.route("http://127.0.0.1:3010/**",lambda r:r.abort("internetdisconnected")); g.context.set_offline(True)
    def on(g): g.context.unroute("http://127.0.0.1:3010/**"); g.context.set_offline(False)
    n=lambda g,i: g.locator(".week > li").nth(i)
    e=person("Emma",True); signup(e,"Emma"); expect(e.get_by_text("Noch ist kein Topf")).to_be_visible(); e1=rec(e,"Emmas Lasagne","500 g Mehl\n2 Zwiebeln\n1 Prise Salz"); e2=rec(e,"Emmas Gulasch","3 Zwiebeln\n1 kg Kartoffeln"); rec(e,"Emmas Geheimnis","1 Ei")
    # Stand von vor dem Abgleich, nur auf dem Gerät
    uid=e.evaluate("JSON.parse(localStorage.getItem('casserole.plan')).userId")
    e.evaluate("([u,d,r])=>{localStorage.removeItem('casserole.plan');localStorage.setItem('casserole.woche',JSON.stringify({userId:u,value:{days:{[d]:r}}}));localStorage.setItem('casserole.einkauf',JSON.stringify({userId:u,list:{recipes:{[r]:2},done:{},extra:[{id:crypto.randomUUID(),text:'Kerzen',done:false}]}}))}",[uid,D(0),e1])
    e.goto("about:blank"); e.goto(W); expect(n(e,0)).to_contain_text("Emmas Lasagne"); e.goto(U+"#/einkauf"); expect(e.get_by_label("Kerzen")).to_be_visible(); expect(e.locator(".shop-recipes li")).to_contain_text("8 P"); assert e.evaluate("localStorage.getItem('casserole.woche')") is None; ok("Bisheriger Plan und Liste vom Gerät übernommen")
    e.wait_for_timeout(500); e.evaluate("localStorage.removeItem('casserole.plan')"); e.goto("about:blank"); e.goto(W); expect(n(e,0)).to_contain_text("Emmas Lasagne"); ok("Neues Gerät: Plan kommt aus der Datenbank")
    e.wait_for_timeout(300); e.get_by_role("button",name="Plan teilen").click(); e.get_by_role("button",name="Einladungslink erstellen").click(); link=e.get_by_label("Einladungslink").input_value(); e.wait_for_timeout(300); e.screenshot(path=S+"z1-teilen.png"); e.get_by_role("button",name="Schliessen").click()
    # Finn plant zuerst allein
    f=person("Finn",False); signup(f,"Finn"); expect(f.get_by_text("Noch ist kein Topf")).to_be_visible(); f1=rec(f,"Finns Fischstäbli","2 Zwiebeln\n400 g Fisch"); rec(f,"Finns Geheimnis","1 Ei"); f.goto(W); expect(f.get_by_text("Nur du siehst diesen Plan")).to_be_visible()
    for i in (0,1): n(f,i).get_by_role("button").click(); f.locator(".pick-list button",has_text="Fischstäbli").click()
    f.wait_for_timeout(400); f.goto(link); expect(f.get_by_role("heading",name="Emma teilt mit dir den Wochenplan")).to_be_visible(); f.screenshot(path=S+"z2-einladung.png"); f.get_by_role("button",name="Einladung annehmen").click(); expect(f.locator(".week-share")).to_have_text("Gemeinsam mit Emma"); f.goto(W)
    expect(n(f,0)).to_contain_text("Emmas Lasagne"); expect(n(f,1)).to_contain_text("Finns Fischstäbli"); f.wait_for_timeout(500); f.screenshot(path=S+"z3-finn.png"); ok("Finn nimmt an: Emmas Tag bleibt, Finns freier Tag kommt dazu")
    f.goto(U+"#/"); expect(f.locator(".grid > li")).to_have_count(3); assert "Geheimnis" in f.locator("body").inner_text() and "Emmas Geheimnis" not in f.locator("body").inner_text(); ok("Finn sieht nur Emmas geplantes Rezept")
    e.evaluate(SEE); expect(n(e,1)).to_contain_text("Finns Fischstäbli"); expect(e.get_by_text("Gemeinsam mit Finn")).to_be_visible(); e.wait_for_timeout(500); e.screenshot(path=S+"z4-emma.png"); ok("Emma sieht Finns Eintrag und Namen")
    # Beide ändern
    f.goto(W); n(f,0).get_by_role("button",name=re.compile("ändern")).click(); f.get_by_role("button",name="Auf Mittwoch legen").click(); n(e,4).get_by_role("button").click(); e.locator(".pick-list button",has_text="Gulasch").click(); f.wait_for_timeout(600)
    for g in (e,f): g.evaluate(SEE)
    for g in (e,f): expect(n(g,2)).to_contain_text("Emmas Lasagne"); expect(n(g,4)).to_contain_text("Emmas Gulasch"); expect(n(g,0)).to_contain_text("Rezept wählen")
    ok("Beide ändern gleichzeitig, beide haben denselben Stand")
    for g,t in ((e,"Emmas Gulasch"),(f,"Finns")): n(g,2).get_by_role("button",name="Mittwoch: weiteres Menü").click(); g.wait_for_selector(".pick-list")
    tf=[x for x in f.locator(".pick-list .grid-title").all_inner_texts() if x.startswith("Finns")][0]
    e.locator(".pick-list button",has_text="Emmas Gulasch").click(); f.locator(".pick-list button",has_text=tf).click(); f.wait_for_timeout(900); e.evaluate(SEE); f.evaluate(SEE)
    for g in (e,f): expect(n(g,2).locator(".week-recipe")).to_have_count(3); expect(n(g,2)).to_contain_text(tf); expect(n(g,2)).to_contain_text("Emmas Gulasch")
    ok("Beide legen gleichzeitig am selben Tag etwas dazu, nichts geht verloren")
    for t in ("Emmas Gulasch",tf): n(e,2).get_by_role("button",name=re.compile(re.escape(t)+".*ändern")).click(); e.get_by_role("button",name="Aus dem Plan nehmen").click()
    e.wait_for_timeout(700); f.evaluate(SEE); expect(n(f,2).locator(".week-recipe")).to_have_count(1)
    # Gemeinsame Liste, Emma ohne Empfang
    f.get_by_role("button",name="Einkaufsliste für die Woche").click(); 
    if f.get_by_role("button",name="Durch diese Woche ersetzen").count(): f.get_by_role("button",name="Durch diese Woche ersetzen").click()
    expect(f.locator(".buy",has_text="Zwiebeln")).to_contain_text("7"); f.wait_for_timeout(500); e.goto(U+"#/einkauf"); e.evaluate(SEE); expect(e.locator(".buy",has_text="Zwiebeln")).to_contain_text("7"); expect(e.get_by_text("Gemeinsam mit Finn")).to_be_visible(); ok("Dieselbe Einkaufsliste")
    off(e); e.locator(".buy",has_text="Zwiebeln").locator("input").check(); e.locator(".buy",has_text="Mehl").locator("input").check(); expect(e.get_by_text("Du kannst weiter abhaken")).to_be_visible(); e.screenshot(path=S+"z5-offline.png"); f.locator(".buy",has_text="400 g").locator("input").check(); f.locator(".buy",has_text="Kartoffeln").locator("input").check(); f.wait_for_timeout(500); f.evaluate(SEE); f.wait_for_timeout(500); expect(f.locator(".buy",has_text="Zwiebeln").locator("input")).not_to_be_checked()
    on(e); e.wait_for_timeout(1500); f.evaluate(SEE)
    for g in (e,f):
        for x in ("Zwiebeln","Mehl","Kartoffeln"): expect(g.locator(".buy",has_text=x).locator("input")).to_be_checked()
    expect(e.get_by_text("Du kannst weiter abhaken")).to_have_count(0); ok("Emma hakt ohne Empfang ab, Finn gleichzeitig mit: danach stimmt alles")
    off(e); e.locator(".buy",has_text="Mehl").locator("input").uncheck(); e.wait_for_timeout(200); pend=e.evaluate("JSON.parse(localStorage.getItem('casserole.plan')).value.waiting.length"); assert pend==1; on(e); e.wait_for_timeout(900); assert e.evaluate("JSON.parse(localStorage.getItem('casserole.plan')).value.waiting.length")==0; ok("Wartendes übersteht und geht hinaus")
    # Finn: nur Emma darf einladen
    f.goto(W); f.get_by_role("button",name="Plan teilen").click(); expect(f.get_by_text("Einladen kann nur Emma")).to_be_visible(); f.wait_for_timeout(300); f.screenshot(path=S+"z6-gast.png"); f.get_by_role("button",name="Plan verlassen").click(); expect(f.get_by_text("Nur du siehst diesen Plan")).to_be_visible(); expect(n(f,1)).to_contain_text("Finns Fischstäbli"); expect(n(f,4)).to_contain_text("Nicht mit dir geteiltes Rezept"); ok("Finn verlässt, behält eine Kopie, sieht Emmas Rezepte nicht mehr"); f.wait_for_timeout(300); f.screenshot(path=S+"z7-danach.png")
    e.goto(W); e.evaluate(SEE); expect(e.get_by_text("Nur du siehst diesen Plan")).to_be_visible(); expect(n(e,1)).to_contain_text("Nicht mit dir geteiltes"); f.goto("about:blank"); f.goto(link); expect(f.get_by_text("Dieser Link gilt nicht mehr")).to_be_visible(); ok("Alter Link gilt nicht mehr")
    # Nochmals einladen und entfernen
    e.get_by_role("button",name="Plan teilen").click(); e.get_by_role("button",name="Einladungslink erstellen").click(); link=e.get_by_label("Einladungslink").input_value(); f.goto(link); f.get_by_role("button",name="Einladung annehmen").click(); expect(f.get_by_text("Gemeinsam mit Emma")).to_be_visible(); e.get_by_role("button",name="Schliessen").click(); e.evaluate(SEE); expect(e.get_by_text("Gemeinsam mit Finn")).to_be_visible(); e.get_by_role("button",name="Plan teilen").click(); e.get_by_role("button",name="Entfernen").click(); expect(e.get_by_text("Hat Zugriff")).to_have_count(0); expect(e.get_by_role("button",name="Einladungslink erstellen")).to_be_visible(); f.evaluate(SEE); expect(f.get_by_text("Nur du siehst diesen Plan")).to_be_visible(); ok("Emma entfernt Finn")
    b.close(); fertig(logs)
