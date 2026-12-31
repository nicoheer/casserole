import re,json
from umgebung import *
import os
logs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=["--no-sandbox"]); c=b.new_context(service_workers="allow",viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True,has_touch=True,locale="de-CH",permissions=["clipboard-read","clipboard-write"]); a=c.new_page(); a.set_default_timeout(12000)
    a.on("pageerror",lambda e:logs.append(str(e))); a.on("console",lambda m:logs.append(m.text) if m.type=="error" and "WebSocket" not in m.text else None)
    a.goto(U); a.get_by_role("button",name="Neues Konto erstellen").click(); a.get_by_label("Name").fill("Tina"); a.get_by_label("E-Mail").fill("tina@example.invalid"); a.get_by_label("Passwort").fill("Test-1234!"); a.get_by_role("button",name="Konto erstellen").click(); expect(a.get_by_text("Noch ist kein Topf")).to_be_visible()
    a.evaluate("navigator.serviceWorker.ready.then(()=>1)"); a.reload(); a.wait_for_function("navigator.serviceWorker.controller")
    # So schickt Android Geteiltes: ein Formular an share_target
    def teile(text="",url="",title="",bilder=()):
        m=json.loads(open(R+"public/manifest.webmanifest").read())["share_target"]
        a.goto(U+"#/"); a.wait_for_timeout(300); n=len(bilder)
        a.evaluate("""([act,t,u,ti,n])=>{const f=document.createElement('form');f.method='POST';f.enctype='multipart/form-data';f.action=new URL(act,location.origin+'/casserole/');f.id='tf';for(const [k,v] of Object.entries({title:ti,text:t,url:u})){const i=document.createElement('textarea');i.name=k;i.value=v;f.append(i)}if(n){const i=document.createElement('input');i.type='file';i.multiple=true;i.name='photos';f.append(i)}document.body.append(f)}""",[m["action"],text,url,title,n])
        if n: a.locator("#tf input").set_input_files(list(bilder))
        with a.expect_navigation(): a.evaluate("document.getElementById('tf').submit()")
    I=I
    teile(text="Schau mal https://fooby.ch/geschnetzeltes",title="Geschnetzeltes"); expect(a.get_by_label("Name")).to_have_value("Zürcher Geschnetzeltes"); assert "teil" not in a.url,a.url; ok("Android: Link geteilt, Rezept liegt zum Speichern bereit")
    fs=[I+x for x in sorted(os.listdir(I)) if x.endswith((".jpg",".png"))][:2]
    teile(text="https://www.instagram.com/reel/AbC/?igsh=geheim",bilder=fs); expect(a.get_by_label("Name")).to_have_value("Omas Apfelwähe"); ok("Android: zwei Screenshots geteilt, gleich gelesen")
    teile(bilder=fs[:1]); expect(a.get_by_label("Name")).to_have_value("Omas Apfelwähe"); assert a.evaluate("caches.has('casserole-geteilt')") is False; ok("Android: ein Foto ohne Text, Zwischenspeicher ist wieder leer")
    teile(url="https://www.instagram.com/reel/AbC/?igsh=geheim"); expect(a.get_by_label("Link zum Beitrag")).to_have_value("https://www.instagram.com/reel/AbC/"); a.wait_for_timeout(400); a.screenshot(path=S+"t-insta.png"); ok("Android: Instagram-Link fragt nach Screenshots")
    teile(); expect(a.get_by_role("alert")).to_contain_text("nichts angekommen"); ok("Leeres Teilen erklärt sich")
    # iPhone: der Kurzbefehl hängt den Link unverändert an
    a.goto("about:blank"); a.goto(U+"#/neu?teilen=https://fooby.ch/geschnetzeltes?utm=1&b=2".replace("?utm=1&b=2","")); expect(a.get_by_label("Name")).to_have_value("Zürcher Geschnetzeltes"); ok("iPhone: Link vom Kurzbefehl")
    a.goto("about:blank"); a.goto(U+"?share_text=https%3A%2F%2Ffooby.ch%2Fgeschnetzeltes"); expect(a.get_by_label("Name")).to_have_value("Zürcher Geschnetzeltes"); ok("Früher installierte Fassung teilt weiter")
    a.goto("about:blank"); a.goto(U+"?app=1798670715693#/neu?teilen=Suppe%0Ahttps%3A%2F%2Ffooby.ch%2Fgeschnetzeltes"); expect(a.get_by_label("Name")).to_have_value("Zürcher Geschnetzeltes"); assert "app=" not in a.url; ok("Android-App: Link mit Titel, Adresse danach sauber")
    # Zweites Teilen auf der offenen Seite: das Letzte gilt
    a.goto("about:blank"); a.goto(U+"#/neu?teilen=https%3A%2F%2Fwww.instagram.com%2Fp%2FEins%2F"); expect(a.get_by_label("Link zum Beitrag")).to_have_value("https://www.instagram.com/p/Eins/"); a.evaluate("location.hash='#/neu?teilen=https%3A%2F%2Ffooby.ch%2Fgeschnetzeltes'"); expect(a.get_by_label("Name")).to_have_value("Zürcher Geschnetzeltes"); ok("Nochmals geteilt, das Neue gilt")
    # Hilfe
    a.goto("about:blank"); a.goto(U+"#/neu"); a.wait_for_timeout(500); a.screenshot(path=S+"t-neu.png"); a.get_by_role("button",name="Aus anderen Apps").click()
    for n in ("Android","Computer"):
        a.get_by_role("button",name=n,exact=True).click(); a.wait_for_timeout(300); a.screenshot(path=S+f"t-{n}.png")
    code=a.get_by_text("In Casserole speichern").get_attribute("href"); assert code.startswith("javascript:"),code
    expect(a.get_by_role("button",name="iPhone",exact=True)).to_have_count(0); a.get_by_role("button",name="Android",exact=True).click(); expect(a.get_by_role("link",name="App herunterladen")).to_have_attribute("href",re.compile("casserole.apk$"))
    i=b.new_context(viewport={"width":390,"height":844},user_agent="Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1",storage_state=c.storage_state()).new_page(); i.goto(U+"#/neu"); expect(i.get_by_text("Von Instagram")).to_be_visible(); expect(i.get_by_text("Aus anderen Apps")).to_have_count(0); ok("Hilfe: Android über die App, auf dem iPhone gibt es sie nicht")
    # Lesezeichen auf einer fremden Seite mit markiertem Text
    f=c.new_page(); f.route("http://rezept.test/**",lambda r:r.fulfill(content_type="text/html; charset=utf-8",body="<h1>Hallo</h1><p id=r>Apfelwähe: 250 g Mehl, 125 g Butter, 2 Eier, 2 dl Rahm, 3 EL Zucker. Teig kneten, Äpfel verteilen, Guss darübergiessen und 35 Minuten bei 220 Grad backen.</p>")); f.goto("http://rezept.test/a?x=1&y=2")
    f.evaluate("getSelection().selectAllChildren(document.getElementById('r'))")
    with c.expect_page() as neu: f.evaluate(code[len("javascript:"):])
    g=neu.value; g.set_default_timeout(12000); expect(g.get_by_label("Name")).to_have_value("Omas Apfelwähe"); g.get_by_role("button",name="Rezept speichern").click(); expect(g.get_by_role("link",name=re.compile("rezept.test"))).to_have_attribute("href","http://rezept.test/a?x=1&y=2"); ok("Lesezeichen: markierter Text wird gelesen, Quelle stimmt")
    b.close(); fertig(logs)
