import re
from umgebung import *
# Das Widget am Computer, die Meldungen über offenen Fenstern, die Einführung und die Anmeldung auf jeder Bildschirmgrösse
logs=[]
KLEIN=((320,568),(360,640),(390,664),(412,760),(412,915),(844,390),(1100,600),(1366,650),(1440,900),(1920,950))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=["--no-sandbox"]); c=b.new_context(viewport={"width":1366,"height":720}); a=c.new_page(); a.set_default_timeout(9000); a.on("pageerror",lambda e:logs.append(str(e))); a.on("console",lambda m:logs.append(m.text) if m.type=="error" else None)
    a.goto(U); a.wait_for_selector("form"); a.wait_for_timeout(300); zu=[]
    for w,h in KLEIN:
        a.set_viewport_size({"width":w,"height":h}); a.wait_for_timeout(80); zu.append(a.evaluate("document.documentElement.scrollHeight-innerHeight"))
    assert not any(zu),list(zip(KLEIN,zu)); ok("Anmeldung ohne Scrollen auf allen Grössen")
    a.set_viewport_size({"width":1366,"height":720}); a.get_by_role("button",name="Neues Konto erstellen").click(); a.get_by_label("Name").fill("Wim"); a.get_by_label("E-Mail").fill("wim@example.invalid"); a.get_by_label("Passwort").fill("Test-1234!"); a.get_by_role("button",name="Konto erstellen").click(); a.wait_for_selector(".nav")
    # Einführung: jedes Bild ganz zu sehen
    a.goto(U+"#/konto"); a.get_by_role("button",name="Ansehen").first.click(); a.wait_for_selector(".tour")
    for w,h in KLEIN:
        a.set_viewport_size({"width":w,"height":h}); a.wait_for_timeout(200)
        r=a.evaluate("""()=>[...document.querySelectorAll('.tour-track > li')].flatMap((l,i)=>{const p=l.querySelector('.tour-picture').getBoundingClientRect(),t=l.querySelector('.tour-text').getBoundingClientRect(),d=l.closest('.tour-track').getBoundingClientRect();
          const raus=[...l.querySelectorAll('.tour-picture > div, .tour-picture > div *')].some(e=>{const x=e.getBoundingClientRect();return x.width&&(x.top<p.top-1||x.bottom>p.bottom+1||x.left<p.left-1||x.right>p.right+1)});
          const a=[];if(raus)a.push(i+' Bild beschnitten');if(p.height<90)a.push(i+' Bild zu klein '+p.height);if(l.querySelector('.tour-text p').getBoundingClientRect().bottom>d.bottom+1)a.push(i+' Text beschnitten');return a})"""); assert not r,(w,h,r)
    a.set_viewport_size({"width":1366,"height":720}); a.wait_for_timeout(200)
    for i in range(8): a.screenshot(path=S+f"w-tour{i}.png"); a.get_by_role("button",name="Weiter").click(); a.wait_for_timeout(600)
    a.screenshot(path=S+"w-tour8.png"); a.get_by_role("button",name="Loslegen").click(); ok("Einführung: kein Bild und kein Text beschnitten")
    # Lesezeichen: Anklicken sagt, was zu tun ist, und die Meldung liegt über dem Fenster
    a.get_by_role("link",name="Erfassen").click(); a.get_by_role("button",name="Aus anderen Apps").click(); a.wait_for_timeout(300); a.get_by_role("link",name="In Casserole speichern").click(); expect(a.locator(".toast")).to_contain_text("ziehen"); a.wait_for_timeout(200); a.screenshot(path=S+"w-hilfe.png"); assert a.evaluate("document.querySelector('.toast-area').matches(':popover-open')"); ok("Meldung liegt über dem offenen Fenster")
    # Widget
    schwebt=a.evaluate("'documentPictureInPicture' in window"); print("     schwebt:",schwebt)
    with c.expect_page() as neu: a.get_by_role("button",name="Widget öffnen").click()
    w=neu.value; expect(w.get_by_text("Rezept hierher ziehen")).to_be_visible(); w.set_viewport_size({"width":300,"height":330}); w.wait_for_timeout(400); w.screenshot(path=S+"w-widget.png"); m=w.evaluate("[innerWidth,innerHeight,document.documentElement.scrollWidth,document.documentElement.scrollHeight]"); assert m[0]>=m[2] and m[1]>=m[3],m; assert w.evaluate("getComputedStyle(document.querySelector('.widget .btn.primary')).backgroundColor")=="rgb(179, 20, 29)"
    w.get_by_label("Link zum Rezept").fill("https://fooby.ch/geschnetzeltes"); w.get_by_role("button",name="Holen").click(); expect(a.get_by_label("Name",exact=True)).to_have_value("Zürcher Geschnetzeltes"); expect(w.get_by_role("button",name="Zu Casserole")).to_be_visible(); w.wait_for_timeout(200); w.screenshot(path=S+"w-widget2.png"); a.get_by_role("button",name="Rezept speichern").click(); expect(a.locator(".recipe-head h1")).to_be_visible(); ok("Widget: Link eingefügt")
    FALLEN="""([links,text,bild])=>{const d=new DataTransfer();if(links)d.setData('text/uri-list',links);if(text)d.setData('text/plain',text);if(bild)d.items.add(new File([Uint8Array.from(atob(bild),c=>c.charCodeAt(0))],'b.jpg',{type:'image/jpeg'}));const z=document.querySelector('.widget-drop');for(const t of ['dragover','drop'])z.dispatchEvent(new DragEvent(t,{bubbles:true,cancelable:true,dataTransfer:d}))}"""
    import base64
    w.evaluate(FALLEN,["https://fooby.ch/geschnetzeltes","https://fooby.ch/geschnetzeltes",None]); expect(a.get_by_role("heading",name="Stimmt alles?")).to_be_visible(); expect(a.get_by_label("Name",exact=True)).to_have_value("Zürcher Geschnetzeltes"); a.get_by_role("button",name="Rezept speichern").click(); expect(a.locator(".recipe-head h1")).to_be_visible()
    w.evaluate(FALLEN,[None,None,base64.b64encode(open(I+"seite.jpg","rb").read()).decode()]); expect(a.get_by_label("Name",exact=True)).to_have_value("Omas Apfelwähe"); a.get_by_role("button",name="Rezept speichern").click(); expect(a.locator(".recipe-head h1")).to_be_visible(); ok("Widget: Link und Bild hineingezogen")
    w.evaluate(FALLEN,[None,None,None]); expect(w.get_by_role("status")).to_contain_text("nichts anfangen"); w.close(); a.wait_for_timeout(200); a.goto(U+"#/neu"); a.get_by_role("button",name="Aus anderen Apps").click()
    with c.expect_page() as neu: a.get_by_role("button",name="Widget öffnen").click()
    expect(neu.value.get_by_text("Rezept hierher ziehen")).to_be_visible(); ok("Widget geschlossen und nochmals geöffnet")
    b.close(); fertig(logs)
