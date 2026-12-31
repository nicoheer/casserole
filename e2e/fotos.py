import re,time
from umgebung import *
logs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=["--no-sandbox","--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"]); c=b.new_context(viewport={"width":390,"height":740},device_scale_factor=2,is_mobile=True,has_touch=True,permissions=["camera"]); a=c.new_page(); a.set_default_timeout(15000); a.on("pageerror",lambda e:logs.append(str(e)))
    a.goto(U); a.get_by_label("E-Mail").fill("anna@example.invalid"); a.get_by_label("Passwort").fill("Test-1234!"); a.get_by_role("button",name="Anmelden").click(); a.wait_for_selector(".nav")
    a.goto(U+"#/neu"); a.get_by_role("button",name="Foto aufnehmen").click(); expect(a.get_by_role("button",name="Auslösen")).to_be_enabled(); a.wait_for_timeout(300); a.get_by_role("button",name="Auslösen").click(); expect(a.get_by_role("button",name="Rezept lesen")).to_be_enabled(); a.wait_for_timeout(300); a.screenshot(path=S+"f1.png")
    a.get_by_role("button",name="Nochmals").click(); expect(a.get_by_role("button",name="Auslösen")).to_be_visible(); expect(a.locator(".camera-count")).to_have_text(""); a.get_by_role("button",name="Auslösen").click(); a.get_by_role("button",name="Weitere Seite").click(); a.get_by_role("button",name="Auslösen").click(); expect(a.get_by_text("2 Fotos.")).to_be_visible(); ok("Nochmals und weitere Seite")
    open(TMP+"gemfail","w").write("2"); vals=[]
    a.get_by_role("button",name="Rezept lesen").click(); a.wait_for_selector(".progress")
    for i in range(80):
        if not a.locator(".progress").count(): break
        try: vals.append((int(a.locator(".progress").get_attribute("aria-valuenow",timeout=400)),a.locator("h1").inner_text(timeout=400)))
        except Exception: break
        if i==12: a.screenshot(path=S+"f2.png")
        a.wait_for_timeout(100)
    n=[v for v,_ in vals]; assert n==sorted(n) and n[-1]>n[0],n; print("    ",n[0],"→",n[-1],list(dict.fromkeys(t for _,t in vals)))
    expect(a.get_by_role("heading",name="Stimmt alles?")).to_be_visible(); ok("Direkt nach dem Auslösen gelesen, obwohl Gemini zweimal überlastet war")
    a.goto(U+"#/neu"); a.wait_for_timeout(300)
    if a.get_by_role("button",name="Verwerfen").count(): a.get_by_role("button",name="Verwerfen").click()
    open(TMP+"gemfail","w").write("9"); a.locator("input[data-way=gallery]").set_input_files(I+"waehe.jpg"); a.get_by_role("button",name="Rezept lesen").click(); expect(a.get_by_role("alert")).to_contain_text("mehrmals versucht"); expect(a.locator(".thumb")).to_have_count(1); assert open(TMP+"gemfail").read()=="5"; open(TMP+"gemfail","w").write("0"); a.wait_for_timeout(300); a.screenshot(path=S+"f3.png"); a.get_by_role("button",name="Rezept lesen").click(); expect(a.get_by_role("heading",name="Stimmt alles?")).to_be_visible(); ok("Bleibt es überlastet: klare Meldung nach 4 Versuchen, Foto bleibt")
    b.close()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=["--no-sandbox"]); a=b.new_context(viewport={"width":390,"height":740}).new_page(); a.goto(U); a.get_by_label("E-Mail").fill("anna@example.invalid"); a.get_by_label("Passwort").fill("Test-1234!"); a.get_by_role("button",name="Anmelden").click(); a.wait_for_selector(".nav")
    def go(label,rec,hang,want):
        open(TMP+"gemrec","w").write(str(rec)); open(TMP+"gemhang","w").write("1" if hang else "")
        a.goto(U+"#/konto"); a.goto(U+"#/neu"); 
        if a.get_by_role("button",name="Verwerfen").count(): a.get_by_role("button",name="Verwerfen").click()
        a.locator("input[data-way=gallery]").set_input_files(I+"waehe.jpg"); t=time.time(); a.get_by_role("button",name="Rezept lesen").click(); expect(a.get_by_text(want)).to_be_visible(timeout=70000); print("ok  ",label,round(time.time()-t),"s",flush=True)
    go("Wörtlich gesperrt, dann in Stichworten",1,False,"Stimmt alles?"); go("Hauptmodell stumm, erstes Ersatzmodell gesperrt wie heute",1,True,"Stimmt alles?"); go("Alle gesperrt",9,False,"Google gibt diesen gedruckten Text nicht heraus")
    open(TMP+"gemrec","w").write("0"); open(TMP+"gemhang","w").write(""); b.close()
fertig(logs)
