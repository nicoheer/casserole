import base64,re
from umgebung import *
# Die Brücke zur Android-App (MainActivity.java) nachgestellt. G zeigt, was bei ihr angekommen ist.
B=base64.b64encode(open(I+"waehe.jpg","rb").read()).decode()
BRUECKE="""window.G={text:'',bilder:[],done:0,datei:[],teilt:[],wach:null,weg:[]};window.CasseroleAndroid={sharedText:()=>G.text,sharedImages:()=>G.bilder.length,sharedImage:n=>G.bilder[n]??'',sharedDone(){G.text='';G.bilder=[];G.done++},saveStart(n,t){G.datei=[n,t,''];return true},saveChunk(b){G.datei[2]+=atob(b);return true},saveEnd(s){G.datei[3]=s;return true},share(t){G.teilt.push(t);return true},awake(o){G.wach=o},version:()=>2,leave(t){G.weg.push(t)}};"""
logs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=["--no-sandbox"]); c=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,permissions=["clipboard-read","clipboard-write"]); c.add_init_script(BRUECKE)
    a=c.new_page(); a.set_default_timeout(9000); a.on("pageerror",lambda e:logs.append(str(e))); a.on("console",lambda m:logs.append(m.text) if m.type=="error" else None)
    a.goto(U); a.get_by_role("button",name="Neues Konto erstellen").click(); a.get_by_label("Name").fill("Ada"); a.get_by_label("E-Mail").fill("ada@example.invalid"); a.get_by_label("Passwort").fill("Test-1234!"); a.get_by_role("button",name="Konto erstellen").click(); a.wait_for_selector(".nav"); expect(a.locator("#start")).to_have_count(0)
    weg=lambda: a.evaluate("G.weg")
    # Aus einer anderen App: speichern, Film, zurück dorthin
    a.evaluate("b=>{G.bilder=['image/jpeg,'+b,'image/jpeg,'+b];androidShared()}",B); expect(a.get_by_label("Name",exact=True)).to_have_value("Omas Apfelwähe"); assert a.evaluate("G.done")==1; a.get_by_role("button",name="Rezept speichern").click()
    F=a.locator("#start.schluss"); expect(F).to_be_visible(); assert not weg(); assert a.evaluate("['.s-dampf','.s-wort','.s-bunt'].every(k=>[...document.querySelectorAll('#start '+k)].every(e=>getComputedStyle(e).display=='none'))")
    a.wait_for_timeout(800); expect(F).to_be_visible(); a.wait_for_timeout(500); assert weg()==["In Casserole gespeichert"],weg(); expect(F).to_have_count(0); expect(a.locator(".recipe-head h1")).to_have_text("Omas Apfelwähe"); ok("Geteilt und gespeichert: Film, dann zurück in die andere App, das Rezept ist da")
    # Selbst erfasst: bleibt in Casserole
    a.goto(U+"#/neu"); a.get_by_role("link",name="Rezept schreiben").click(); a.get_by_label("Name",exact=True).fill("Brot"); a.get_by_role("button",name="Rezept speichern").click(); expect(a.locator(".recipe-head h1")).to_have_text("Brot"); a.wait_for_timeout(1500); assert len(weg())==1; ok("Selbst erfasst: Casserole bleibt offen")
    a.evaluate("G.text='Schau: https://fooby.ch/geschnetzeltes';androidShared()"); expect(a.get_by_label("Name",exact=True)).to_have_value("Zürcher Geschnetzeltes"); a.evaluate("androidBack()"); expect(a.locator("dialog[open]")).to_have_count(1); assert a.evaluate("androidBack()") is True; expect(a.locator("dialog[open]")).to_have_count(0); ok("Zurück-Taste fragt nach Ungespeichertem, dann schliesst sie das Fenster")
    a.get_by_role("button",name="Abbrechen").click(); a.get_by_role("button",name="Verwerfen").click(); a.wait_for_timeout(300)
    # Zurück-Taste auf der ersten Seite schliesst die App
    a.goto("about:blank"); a.goto(U); a.wait_for_selector(".nav"); assert a.evaluate("androidBack()") is True; expect(F).to_be_visible(); a.wait_for_timeout(420); a.screenshot(path=S+"a-schluss.png"); a.wait_for_timeout(300); a.screenshot(path=S+"a-schluss2.png"); a.wait_for_timeout(700); assert weg()==[""],weg(); expect(F).to_have_count(0); ok("Zurück-Taste: Film, dann schliesst die App")
    a.evaluate("androidBack();androidBack()"); a.wait_for_timeout(1500); assert weg()==["",""],weg(); ok("Zweimal Zurück schliesst sofort, und nur einmal")
    a.get_by_role("button",name="Als PDF").click(); a.get_by_role("button",name="PDF erstellen").click(); a.get_by_role("button",name="PDF speichern").click(timeout=60000); expect(a.get_by_text("In «Downloads» gespeichert")).to_be_visible(); d=a.evaluate("[G.datei[2].slice(0,5),G.datei[2].slice(-7),G.datei[3]]"); assert d[0]=="%PDF-" and "%%EOF" in d[1] and d[2] is False,d; a.get_by_role("button",name="PDF verschicken").click(); a.wait_for_timeout(1500); assert a.evaluate("G.datei[3]") is True; a.get_by_role("button",name="Schliessen").click(); ok("PDF in Downloads gespeichert und verschickt")
    a.locator(".grid a",has_text="Apfelwähe").first.click(); a.get_by_role("button",name="Bildschirm anlassen").click(); assert a.evaluate("G.wach") is True; assert a.evaluate("androidBack()"); a.wait_for_timeout(500); assert a.evaluate("G.wach") is False; ok("Bildschirm bleibt an, beim Verlassen nicht mehr")
    # Fassung 1 der App kann sich nicht selbst schliessen
    c.add_init_script("delete CasseroleAndroid.leave;delete CasseroleAndroid.version"); a.goto("about:blank"); a.goto(U); a.wait_for_selector(".nav"); assert a.evaluate("androidBack()") is False; expect(F).to_have_count(0); a.goto(U+"#/konto"); expect(a.get_by_role("link",name="Neue Fassung der Android-App herunterladen")).to_have_attribute("href",re.compile("^http://.*/casserole/casserole.apk$")); a.wait_for_timeout(300); a.screenshot(path=S+"a-neu.png"); ok("Ältere Android-App läuft weiter und zeigt die neue Fassung an")
    b.close(); fertig(logs)
