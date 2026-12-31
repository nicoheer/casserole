// Ersetzt für Tests nur die Aussenwelt: Rezeptseiten und Gemini
const real = globalThis.fetch;
const TMP = Deno.env.get("E2E_TMP");
const page = `<html><head><title>x</title><script type="application/ld+json">${JSON.stringify({ "@type": "Recipe", name: "Z&uuml;rcher Geschnetzeltes", description: "Klassiker mit Champignons und Rahmsauce.", recipeCategory: "Hauptgericht", recipeYield: "4 Personen", totalTime: "PT30M", image: "https://img.fooby.ch/g.jpg", recipeIngredient: ["600 g Kalbshuft", "250 g weisse Champignons", "1 Zwiebel", "5 EL Erdnussöl", "2 EL Mehl", "Salz", "2 dl Weisswein", "1 dl Halbrahm, kalt"], recipeInstructions: [{ "@type": "HowToStep", text: "Fleisch in feine Streifen schneiden." }, { "@type": "HowToStep", text: "Portionenweise im heissen Öl anbraten, mit Mehl bestäuben und warm halten." }, { "@type": "HowToStep", text: "Zwiebel und Pilze andünsten, mit Wein ablöschen und einkochen." }, { "@type": "HowToStep", text: "Rahm und Fleisch dazugeben, heiss werden lassen." }] })}</script></head></html>`;
globalThis.fetch = async (input: any, init?: any) => {
  const url = String(input?.url ?? input);
  if (url.startsWith("http://127.0.0.1")) return real(input, init);
  if (url === "https://fooby.ch/geschnetzeltes") return new Response(null, { status: 301, headers: { location: "https://www.fooby.ch/de/geschnetzeltes" } });
  if (url === "https://www.fooby.ch/de/geschnetzeltes") return new Response(page, { headers: { "content-type": "text/html; charset=utf-8" } });
  if (url === "https://boese.fooby.ch/") return new Response(null, { status: 302, headers: { location: "http://169.254.169.254/latest" } });
  if (url === "https://img.fooby.ch/g.jpg") return new Response(await Deno.readFile(new URL("bilder/geschnetzeltes.jpg", import.meta.url)), { headers: { "content-type": "image/jpeg" } });
  if (url.includes("generativelanguage")) {
    // Überlastung nachstellen: In der Datei steht, wie viele Aufrufe noch scheitern
    if ((await Deno.readTextFile(TMP + "/gemhang").catch(() => "")).trim() && url.includes("3.8-flash")) { console.log("GEMINI hängt", url); await new Promise((_, no) => init.signal.addEventListener("abort", () => no(init.signal.reason))); }
    const rec = Number(await Deno.readTextFile(TMP + "/gemrec").catch(() => "0"));
    if (rec > 0) { await Deno.writeTextFile(TMP + "/gemrec", String(rec - 1)); console.log("GEMINI RECITATION", url); return Response.json({ candidates: [{ finishReason: "RECITATION", content: {} }] }); }
    const left = Number(await Deno.readTextFile(TMP + "/gemfail").catch(() => "0"));
    if (left > 0) { await Deno.writeTextFile(TMP + "/gemfail", String(left - 1)); console.log("GEMINI 503", url); return Response.json({ error: { code: 503, status: "UNAVAILABLE" } }, { status: 503 }); }
    await new Promise((ok) => setTimeout(ok, 1500));
    const b = JSON.parse(init.body); console.log("GEMINI", JSON.parse(init.body).systemInstruction.parts[0].text.includes("Stichworten, zum") ? "KURZ" : "NORMAL", url, Object.keys(init.headers), b.contents[0].parts.map((p: any) => p.inlineData ? `bild ${p.inlineData.data.length}` : p.text.slice(0, 40)));
    return Response.json({ candidates: [{ finishReason: "STOP", content: { parts: [{ thought: true, text: "denk" }, { text: JSON.stringify({ is_recipe: true, title: "Omas Apfelwähe", description: null, categories: ["gebaeck", "dessert"], servings: 8, servings_unit: "Stücke", prep_minutes: 20, total_minutes: 60, ingredients: ["Teig:", "250 g Mehl", "½ TL Salz", "125 g Butter", "Guss:", "2 Eier", "2 dl Rahm", "2–3 EL Zucker"], steps: ["Mehl und Salz mischen, Butter dazuschneiden und verreiben.", "Äpfel in Schnitze schneiden und auf dem Teig verteilen.", "Guss darübergiessen. 35 Minuten bei 220 Grad backen."], notes: "Schmeckt lauwarm am besten.", source_name: null, dish_photo: { image_index: 0, box_2d: [100, 200, 600, 800] } }) }] } }] });
  }
  throw new TypeError("offline " + url);
};
