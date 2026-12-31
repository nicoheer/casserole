package io.github.nicoheer.casserole;

import android.Manifest;
import android.app.Activity;
import android.content.*;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.drawable.ColorDrawable;
import android.net.Uri;
import android.os.*;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.*;
import android.widget.Toast;
import java.io.*;
import java.util.ArrayList;
import java.util.List;

/**
 * Hülle um die Web-App. Nimmt Links, Text und Bilder aus dem Teilen-Menü entgegen und gibt der Seite,
 * was ihr im WebView fehlt: Kamera, Bilderauswahl, Zurück-Taste, Speichern in „Downloads“ und Verschicken.
 * Das Gegenstück in der Web-App ist src/lib/androidApp.ts.
 */
public class MainActivity extends Activity {
  static final String HOST = "nicoheer.github.io", PATH = "/casserole/", HOME = "https://" + HOST + PATH;
  static final int PICK = 1, CAMERA = 2, MAX_IMAGES = 5, MAX_BYTES = 30000000, MAX_TEXT = 20000;
  WebView web;
  ValueCallback<Uri[]> picked;
  PermissionRequest camera;
  /** Geteiltes, bis die Seite es abholt */
  String sharedText = "";
  final List<Uri> sharedImages = new ArrayList<Uri>();

  static boolean ours(Uri u) { return u != null && "https".equals(u.getScheme()) && HOST.equals(u.getHost()) && u.getPath() != null && u.getPath().startsWith(PATH); }

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    boolean night = (getResources().getConfiguration().uiMode & 0x30) == 0x20;
    if (!night) getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | 0x10); // dunkle Zeichen auch in der Navigationsleiste
    if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) WebView.setWebContentsDebuggingEnabled(true);
    web = new WebView(this);
    web.setBackgroundColor(0xfff0b008);
    setContentView(web, new ViewGroup.LayoutParams(-1, -1));
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false); // sonst bleibt das Kamerabild stehen
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    web.setOverScrollMode(WebView.OVER_SCROLL_NEVER);
    web.addJavascriptInterface(new Bridge(), "CasseroleAndroid");
    web.setWebViewClient(new Client());
    web.setWebChromeClient(new Chrome());
    // Zum Beispiel eine neue Fassung dieser App: Das Herunterladen übernimmt der Browser
    web.setDownloadListener(new DownloadListener() {
      @Override public void onDownloadStart(String url, String agent, String disposition, String type, long size) { open(Uri.parse(url)); }
    });
    // Nach einem Neustart durch Android steht im Intent noch das alte Geteilte. Das wurde schon abgeholt.
    boolean fresh = state == null && (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0;
    if (fresh && take(getIntent())) web.loadUrl(HOME + "#/neu?geteilt");
    else if (state == null || web.restoreState(state) == null) web.loadUrl(HOME);
  }
  @Override protected void onNewIntent(Intent i) {
    super.onNewIntent(i);
    // Die Seite navigiert selbst und fragt vorher, wenn etwas noch nicht gespeichert ist
    if (take(i)) web.evaluateJavascript("window.androidShared?window.androidShared():location.replace('" + HOME + "?app=" + System.currentTimeMillis() + "#/neu?geteilt')", null);
  }
  @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); web.saveState(b); }
  @Override protected void onPause() { super.onPause(); web.onPause(); CookieManager.getInstance().flush(); }
  @Override protected void onResume() { super.onResume(); web.onResume(); }
  @Override protected void onDestroy() { ((ViewGroup) web.getParent()).removeView(web); web.destroy(); super.onDestroy(); }

  /** Merkt sich, was eine andere App geteilt hat. false: nichts geteilt */
  boolean take(Intent i) {
    String a = i.getAction();
    boolean many = Intent.ACTION_SEND_MULTIPLE.equals(a);
    if (!many && !Intent.ACTION_SEND.equals(a)) return false;
    synchronized (sharedImages) {
      sharedImages.clear();
      StringBuilder t = new StringBuilder();
      for (String k : new String[]{Intent.EXTRA_SUBJECT, Intent.EXTRA_TEXT}) {
        CharSequence c = i.getCharSequenceExtra(k);
        if (c != null && c.length() > 0) t.append(t.length() > 0 ? "\n" : "").append(c);
      }
      sharedText = t.length() > MAX_TEXT ? t.substring(0, MAX_TEXT) : t.toString();
      ArrayList<Uri> all = new ArrayList<Uri>();
      if (many) {
        ArrayList<Uri> l = i.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
        if (l != null) all = l;
      } else {
        Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM);
        if (u != null) all.add(u);
      }
      // Nur Inhalte anderer Apps, nie Dateien aus dem eigenen Speicher
      for (Uri u : all) if (u != null && "content".equals(u.getScheme()) && !String.valueOf(u.getAuthority()).contains(getPackageName()) && sharedImages.size() < MAX_IMAGES) sharedImages.add(u);
    }
    return true;
  }

  /* Zurück schliesst zuerst offene Fenster, dann geht es eine Seite zurück, zuletzt in den Hintergrund */
  @Override public void onBackPressed() {
    web.evaluateJavascript("!!(window.androidBack&&window.androidBack())", new ValueCallback<String>() {
      @Override public void onReceiveValue(String v) { if (!"true".equals(v)) moveTaskToBack(true); }
    });
  }

  void open(Uri u) {
    String s = u.getScheme();
    if (!"https".equals(s) && !"http".equals(s) && !"mailto".equals(s) && !"tel".equals(s)) return;
    try { startActivity(new Intent(Intent.ACTION_VIEW, u).addCategory(Intent.CATEGORY_BROWSABLE)); }
    catch (ActivityNotFoundException e) { note("Keine passende App gefunden"); }
  }
  void note(final String t) { runOnUiThread(new Runnable() { @Override public void run() { Toast.makeText(MainActivity.this, t, Toast.LENGTH_LONG).show(); } }); }

  class Client extends WebViewClient {
    @Override public boolean shouldOverrideUrlLoading(WebView v, String url) {
      Uri u = Uri.parse(url);
      if (ours(u)) return false;
      open(u);
      return true;
    }
    @Override public void onPageCommitVisible(WebView v, String url) {
      int c = getColor(R.color.leiste);
      v.setBackgroundColor(c);
      getWindow().setBackgroundDrawable(new ColorDrawable(c));
    }
    @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
      if (!r.isForMainFrame()) return;
      v.loadDataWithBaseURL(HOME, "<!DOCTYPE html><html lang=de><meta name=viewport content='width=device-width'><body style='margin:0;height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;background:#f0b008;color:#2a1512;font:17px sans-serif;text-align:center'><p style='padding:0 24px'>Casserole braucht beim ersten Start eine Internetverbindung.</p><button style='height:48px;padding:0 22px;border:0;border-radius:10px;background:#b3141d;color:#fff;font:600 16px sans-serif' onclick=\"location.replace('" + HOME + "')\">Nochmals versuchen</button>", "text/html", "utf-8", HOME);
    }
  }

  class Chrome extends WebChromeClient {
    @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
      if (picked != null) picked.onReceiveValue(null);
      picked = cb;
      String[] t = p.getAcceptTypes();
      Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE);
      i.setType(t != null && t.length > 0 && t[0].startsWith("image/") ? "image/*" : "*/*");
      i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
      try { startActivityForResult(i, PICK); return true; }
      catch (ActivityNotFoundException e) { picked = null; note("Keine passende App gefunden"); return false; }
    }
    /** Kamera in der Web-App. Nur für unsere Seite und nur das Bild, kein Ton. */
    @Override public void onPermissionRequest(final PermissionRequest r) {
      runOnUiThread(new Runnable() { @Override public void run() {
        String[] w = r.getResources();
        if (!HOST.equals(r.getOrigin().getHost()) || w.length != 1 || !PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(w[0])) { r.deny(); return; }
        if (checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) { r.grant(w); return; }
        if (camera != null) camera.deny();
        camera = r;
        requestPermissions(new String[]{Manifest.permission.CAMERA}, CAMERA);
      } });
    }
    @Override public void onPermissionRequestCanceled(PermissionRequest r) { if (r == camera) camera = null; }
  }
  @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
    if (code != CAMERA || camera == null) return;
    if (r.length > 0 && r[0] == PackageManager.PERMISSION_GRANTED) camera.grant(camera.getResources());
    else camera.deny();
    camera = null;
  }
  @Override protected void onActivityResult(int code, int res, Intent d) {
    super.onActivityResult(code, res, d);
    if (code != PICK || picked == null) return;
    Uri[] out = null;
    if (res == RESULT_OK && d != null) {
      if (d.getClipData() != null) {
        out = new Uri[d.getClipData().getItemCount()];
        for (int i = 0; i < out.length; i++) out[i] = d.getClipData().getItemAt(i).getUri();
      } else if (d.getData() != null) out = new Uri[]{d.getData()};
    }
    picked.onReceiveValue(out);
    picked = null;
  }

  /** Was die Seite aufrufen darf. Läuft nicht im Haupt-Thread. */
  class Bridge {
    Uri uri; OutputStream out; String mime;

    @JavascriptInterface public String sharedText() { synchronized (sharedImages) { return sharedText; } }
    @JavascriptInterface public int sharedImages() { synchronized (sharedImages) { return sharedImages.size(); } }
    /** Ein geteiltes Bild als "image/jpeg,<base64>", leer, wenn es sich nicht lesen lässt */
    @JavascriptInterface public String sharedImage(int n) {
      Uri u;
      synchronized (sharedImages) { if (n < 0 || n >= sharedImages.size()) return ""; u = sharedImages.get(n); }
      try {
        InputStream in = getContentResolver().openInputStream(u);
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        try {
          byte[] buf = new byte[65536];
          for (int k; (k = in.read(buf)) > 0; ) { b.write(buf, 0, k); if (b.size() > MAX_BYTES) return ""; }
        } finally { in.close(); }
        byte[] d = b.toByteArray();
        String type = getContentResolver().getType(u);
        if (!"image/jpeg".equals(type) && !"image/png".equals(type) && !"image/webp".equals(type)) {
          Bitmap m = BitmapFactory.decodeByteArray(d, 0, d.length); // HEIC kann der WebView nicht lesen
          if (m == null) return "";
          b.reset(); m.compress(Bitmap.CompressFormat.JPEG, 92, b); m.recycle();
          d = b.toByteArray(); type = "image/jpeg";
        }
        return type + "," + Base64.encodeToString(d, Base64.NO_WRAP);
      } catch (Exception e) { return ""; }
    }
    @JavascriptInterface public void sharedDone() { synchronized (sharedImages) { sharedImages.clear(); sharedText = ""; } }

    /** Datei stückweise in „Downloads“ ablegen */
    @JavascriptInterface public synchronized boolean saveStart(String name, String type) {
      try {
        drop();
        mime = type;
        ContentValues v = new ContentValues();
        v.put("_display_name", name.replaceAll("[^\\p{L}\\p{N}._ -]", "_"));
        v.put("mime_type", type);
        v.put("is_pending", 1);
        uri = getContentResolver().insert(Uri.parse("content://media/external/downloads"), v);
        out = getContentResolver().openOutputStream(uri);
        return out != null;
      } catch (Exception e) { drop(); return false; }
    }
    @JavascriptInterface public synchronized boolean saveChunk(String b64) {
      try { out.write(Base64.decode(b64, Base64.DEFAULT)); return true; } catch (Exception e) { drop(); return false; }
    }
    /** send: gleich danach die Auswahl zum Verschicken zeigen */
    @JavascriptInterface public synchronized boolean saveEnd(boolean send) {
      try {
        out.close(); out = null;
        ContentValues v = new ContentValues();
        v.put("is_pending", 0);
        getContentResolver().update(uri, v, null, null);
        if (send) {
          Intent i = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, uri).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
          i.setClipData(ClipData.newRawUri("", uri));
          startActivity(Intent.createChooser(i, null));
        }
        uri = null;
        return true;
      } catch (Exception e) { drop(); return false; }
    }
    void drop() {
      try { if (out != null) out.close(); } catch (IOException e) { /* egal */ }
      if (uri != null) getContentResolver().delete(uri, null, null);
      out = null; uri = null;
    }

    @JavascriptInterface public boolean share(String text) {
      try { startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text), null)); return true; }
      catch (Exception e) { return false; }
    }
    /** Nummer der Fassung, wie versionCode im Manifest */
    @JavascriptInterface public int version() { return 2; }
    /** Zurück zur App, aus der geteilt wurde, oder zum Startbildschirm */
    @JavascriptInterface public void leave(String text) {
      if (text != null && !text.isEmpty()) note(text);
      runOnUiThread(new Runnable() { @Override public void run() { moveTaskToBack(true); } });
    }
    /** Bildschirm beim Kochen anlassen */
    @JavascriptInterface public void awake(final boolean on) {
      runOnUiThread(new Runnable() { @Override public void run() {
        if (on) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
      } });
    }
  }
}
