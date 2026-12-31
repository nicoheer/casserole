import re,os
from umgebung import *
logs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=["--no-sandbox"]); c=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True,has_touch=True); a=c.new_page(); a.set_default_timeout(9000); a.on("pageerror",lambda e:logs.append(str(e))); a.goto(U); a.get_by_label("E-Mail").fill("anna@example.invalid"); a.get_by_label("Passwort").fill("Test-1234!"); a.get_by_role("button",name="Anmelden").click(); a.wait_for_selector(".nav"); a.wait_for_timeout(1000)
    cdp=c.new_cdp_session(a)
    def wisch(x1,y1,x2,y2,n=8,bild=None):
        P=lambda x,y:[{"x":x,"y":y}]
        cdp.send("Input.dispatchTouchEvent",{"type":"touchStart","touchPoints":P(x1,y1)})
        for i in range(1,n+1):
            cdp.send("Input.dispatchTouchEvent",{"type":"touchMove","touchPoints":P(x1+(x2-x1)*i/n,y1+(y2-y1)*i/n)}); a.wait_for_timeout(16)
            if bild and i==n//2: a.screenshot(path=S+bild)
        cdp.send("Input.dispatchTouchEvent",{"type":"touchEnd","touchPoints":[]}); a.wait_for_timeout(350)
    a.goto(U+"#/woche"); T=a.locator(".week-head h1"); expect(T).to_have_text("Diese Woche")
    if a.get_by_role("button",name=re.compile("^Samstag: Rezept")).count(): a.get_by_role("button",name=re.compile("^Samstag: Rezept")).click(); a.locator(".pick-list button").first.click(); a.wait_for_timeout(300)
    wisch(330,400,90,410,bild="w-wisch.png"); expect(T).to_have_text("Nächste Woche"); ok("Nach links: nächste Woche")
    wisch(80,400,320,405); expect(T).to_have_text("Diese Woche"); wisch(80,400,320,405); expect(T).not_to_have_text("Diese Woche"); wisch(320,400,80,405); ok("Nach rechts: Woche davor, und zurück")
    wisch(300,400,260,402,n=20); expect(T).to_have_text("Diese Woche"); assert a.evaluate("document.querySelector('.week-page').style.transform")==""; ok("Kurzes Ziehen springt zurück")
    y0=a.evaluate("scrollY"); wisch(200,600,215,250); assert a.evaluate("scrollY")>y0+50,(y0,a.evaluate("scrollY")); expect(T).to_have_text("Diese Woche"); ok("Senkrecht scrollt die Seite")
    a.evaluate("scrollTo(0,0)"); wisch(18,400,250,400); expect(T).to_have_text("Diese Woche"); ok("Vom Bildschirmrand aus blättert die Woche nicht")
    r=a.locator(".week-recipe").first; r.scroll_into_view_if_needed(); q=r.bounding_box(); y=q["y"]+q["height"]/2; wisch(q["x"]+q["width"]-20,y,q["x"]-50,y); assert "#/woche" in a.url,a.url; expect(T).to_have_text("Nächste Woche"); a.get_by_role("button",name="Woche davor").click(); r.click(); expect(a).to_have_url(re.compile("rezept/")); ok("Wischen auf einem Rezept öffnet es nicht, Tippen schon")
    assert a.evaluate("document.documentElement.scrollWidth<=innerWidth")
    # Einkaufsliste
    a.goto(U+"#/woche"); a.get_by_role("button",name="Einkaufsliste für die Woche").click(); a.wait_for_timeout(400)
    if a.get_by_role("button",name="Durch diese Woche ersetzen").count(): a.get_by_role("button",name="Durch diese Woche ersetzen").click()
    A=a.locator("details.aisle"); A.first.wait_for(); n=A.count(); assert n>=3,n; a.wait_for_timeout(300); a.screenshot(path=S+"k-offen.png")
    k=A.nth(0).locator(".buy").count(); A.nth(0).locator(".buy input").first.check(); A.nth(0).locator("summary").click(); expect(A.nth(0).locator(".buy").first).to_be_hidden(); expect(A.nth(0).locator("summary")).to_contain_text(f"Noch {k-1}" if k>1 else "Alles im Korb"); A.nth(1).locator("summary").click(); a.wait_for_timeout(200); a.screenshot(path=S+"k-zu.png"); ok("Zwei Kategorien zugeklappt, Rest steht dabei")
    a.reload(); expect(A.nth(1).locator(".buy").first).to_be_hidden(); expect(A.nth(2).locator(".buy, form").first).to_be_visible(); A.nth(0).locator("summary").click(); expect(A.nth(0).locator(".buy").first).to_be_visible(); ok("Bleibt nach dem Neuladen, lässt sich wieder öffnen")
    x=b.new_context(viewport={"width":320,"height":640},storage_state=c.storage_state(),color_scheme="dark"); g=x.new_page(); g.goto(U+"#/einkauf"); g.wait_for_selector(".aisle"); g.wait_for_timeout(3600); g.screenshot(path=S+"k-dunkel.png"); g.goto(U+"#/neu"); g.wait_for_timeout(500); g.screenshot(path=S+"k-neu320.png"); assert g.evaluate("document.documentElement.scrollWidth<=innerWidth"); print("Erfassen Höhe zu viel", g.evaluate("document.documentElement.scrollHeight-innerHeight"))
    b.close(); fertig(logs)
