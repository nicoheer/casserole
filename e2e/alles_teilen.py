import re
from umgebung import *
# «Alle teilen» mit Wochenplan und Einkaufsliste
logs=[]
SEE="document.dispatchEvent(new Event('visibilitychange'))"
with sync_playwright() as p:
    b=p.chromium.launch(executable_path=CHROME,args=["--no-sandbox"])
    def neu(name,link=U):
        c=b.new_context(viewport={"width":390,"height":844},device_scale_factor=2,is_mobile=True,has_touch=True,locale="de-CH"); g=c.new_page(); g.set_default_timeout(9000); g.on("pageerror",lambda e:logs.append(str(e))); g.on("console",lambda m:logs.append(m.text) if m.type=="error" else None)
        g.goto(link)
        if link==U: g.get_by_role("button",name="Neues Konto erstellen").click()
        g.get_by_label("Name").fill(name); g.get_by_label("E-Mail").fill(name.lower()+"@example.invalid"); g.get_by_label("Passwort").fill("Test-1234!"); g.get_by_role("button",name="Konto erstellen").click(); g.wait_for_selector(".nav"); return g
    def rezept(g,titel,zutat):
        g.goto(U+"#/neu"); g.locator("a.way-row").click(); g.get_by_label("Name",exact=True).fill(titel); g.get_by_role("button",name="Hauptgang",exact=True).click(); g.get_by_role("tab",name="Zutaten").click(); g.locator("#ingredients").fill(zutat); g.get_by_role("button",name="Rezept speichern").click(); expect(g.locator(".recipe-head h1")).to_have_text(titel)
    def plane(g,tag,titel): g.goto(U+"#/woche"); g.get_by_role("button",name=f"{tag}: Rezept wählen").click(); g.locator(".pick-list button",has_text=titel).click(); expect(g.locator("dialog")).to_have_count(0)
    def link(g,plan=True):
        g.goto(U+"#/"); g.get_by_role("button",name="Alle teilen").click(); k=g.get_by_label("Auch Wochenplan und Einkaufsliste"); expect(k).to_be_checked(); k.set_checked(plan); g.wait_for_timeout(500)
        if g.get_by_role("button",name="Einladungslink erstellen").count(): g.get_by_role("button",name="Einladungslink erstellen").click()
        l=g.get_by_label("Einladungslink").input_value(); g.wait_for_timeout(300); g.screenshot(path=S+"v-teilen.png"); g.get_by_role("button",name="Schliessen").click(); return l
    a=neu("Mia"); rezept(a,"Curry","400 g Kartoffeln"); rezept(a,"Ofengemüse","3 Zucchetti"); plane(a,"Freitag","Curry"); a.get_by_role("button",name="Einkaufsliste für die Woche").click(); expect(a.get_by_label("Kartoffeln")).to_be_visible()
    nur=link(a,False); assert re.search(r"/einladung/[0-9a-f]{36}$",nur),nur; l=link(a); assert re.search(r"/einladung/[0-9a-f]{36}-[0-9a-f]{36}$",l),l; assert nur in l; ok("Ein Link für alles, ohne Häkchen nur die Sammlung")
    # Neues Konto über den Link
    f=neu("Lea",l); expect(f.get_by_role("heading",name="Mia teilt mit dir alle Rezepte, den Wochenplan und die Einkaufsliste")).to_be_visible(); expect(f.get_by_label("Wochenplan und Einkaufsliste gemeinsam")).to_be_checked(); f.wait_for_timeout(300); f.screenshot(path=S+"v-einladung.png"); f.get_by_role("button",name="Einladung annehmen").click(); expect(f.locator(".grid > li")).to_have_count(2); ok("Neues Konto über den Link, sieht alle Rezepte")
    f.goto(U+"#/woche"); expect(f.locator(".week-share")).to_have_text("Gemeinsam mit Mia"); expect(f.get_by_text("Curry")).to_be_visible(); plane(f,"Samstag","Ofengemüse"); f.goto(U+"#/einkauf"); f.get_by_label("Kartoffeln").check(); f.wait_for_timeout(600)
    a.goto(U+"#/einkauf"); a.evaluate(SEE); expect(a.get_by_label("Kartoffeln")).to_be_checked(); a.goto(U+"#/woche"); expect(a.get_by_text("Ofengemüse")).to_be_visible(); ok("Lea plant und hakt ab, Mia sieht beides")
    # Wer schon mit jemandem plant, wird nicht aus Versehen herausgenommen
    g=neu("Ben"); rezept(g,"Pizza","1 Teig"); l2=link(g); f.goto(l2); k=f.get_by_label("Wochenplan und Einkaufsliste gemeinsam"); expect(k).not_to_be_checked(); expect(f.get_by_text("Mit dem Häkchen verlässt du diesen Plan")).to_be_visible(); f.get_by_role("button",name="Einladung annehmen").click(); expect(f.locator(".grid > li")).to_have_count(3); f.goto(U+"#/woche"); expect(f.locator(".week-share")).to_have_text("Gemeinsam mit Mia"); ok("Bestehender gemeinsamer Plan bleibt")
    # Lea kann Mias Plan nicht weiterverteilen
    f.goto(U+"#/"); f.get_by_role("button",name="Alle teilen").click(); expect(f.get_by_text("Dazu einladen kann nur Mia")).to_be_visible(); expect(f.get_by_label("Auch Wochenplan und Einkaufsliste")).to_have_count(0); f.get_by_role("button",name="Schliessen").click()
    # Entfernen nimmt beides weg
    a.goto(U+"#/"); a.get_by_role("button",name="Alle teilen").click(); expect(a.locator(".rows li")).to_contain_text("plant mit"); a.wait_for_timeout(300); a.screenshot(path=S+"v-zugriff.png"); a.get_by_role("button",name="Entfernen").click(); expect(a.locator(".rows li")).to_have_count(0); assert sql("select count(*) from plan_members where plan_id in (select m.plan_id from plan_members m join auth.users u on u.id=m.user_id where u.email in ('mia@example.invalid','lea@example.invalid'))")=="2"; f.evaluate(SEE); f.goto(U+"#/woche"); expect(f.locator(".week-share")).not_to_contain_text("Mia"); ok("Entfernen gilt für Rezepte, Plan und Liste")
    b.close(); fertig(logs)
