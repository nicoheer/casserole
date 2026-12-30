package io.github.nicoheer.casserole;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.text.TextUtils;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

import java.util.ArrayList;
import java.util.List;

/**
 * Startet Casserole in Chrome, ohne Adresszeile. Bilder reicht die Bibliothek als Formular weiter
 * (share_target in strings.xml, Empfänger ist public/sw.js). Text und Links kommen in die Adresse,
 * das geht auch beim allerersten Start und wird nicht an den Server geschickt.
 */
public class MainActivity extends LauncherActivity {
    private static final String APP = "https://nicoheer.github.io/casserole/";

    @Override
    protected void onCreate(Bundle state) {
        Uri link = sharedText(getIntent());
        if (link != null) {
            setIntent(new Intent(Intent.ACTION_VIEW, link, this, MainActivity.class).setFlags(getIntent().getFlags()));
        }
        super.onCreate(state);
    }

    private static Uri sharedText(Intent intent) {
        if (!Intent.ACTION_SEND.equals(intent.getAction()) || intent.hasExtra(Intent.EXTRA_STREAM)) return null;
        List<String> parts = new ArrayList<>();
        for (String key : new String[] {Intent.EXTRA_SUBJECT, Intent.EXTRA_TEXT}) {
            CharSequence part = intent.getCharSequenceExtra(key);
            if (!TextUtils.isEmpty(part)) parts.add(part.toString());
        }
        String text = TextUtils.join("\n", parts);
        // Die Zeit macht jede Adresse neu. Ist Casserole schon offen, lädt Chrome sonst nichts, wenn sich nur der Teil nach # ändert.
        return Uri.parse(APP + "?app=" + System.currentTimeMillis() + "#/neu?teilen=" + Uri.encode(text.length() > 20000 ? text.substring(0, 20000) : text));
    }
}
