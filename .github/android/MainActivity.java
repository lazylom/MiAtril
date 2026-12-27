package app.miatril;

import android.content.Intent;
import android.os.Bundle;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

// Recibe texto de "Compartir" (ACTION_SEND, text/plain) y se lo pasa a la web mediante MiAtrilSharePlugin.
public class MainActivity extends BridgeActivity {
  @Override
  public void onCreate(Bundle savedInstanceState) {
    registerPlugin(MiAtrilSharePlugin.class);
    super.onCreate(savedInstanceState);
    readShare(getIntent());
  }

  @Override
  protected void onNewIntent(Intent intent) {
    super.onNewIntent(intent);
    setIntent(intent);
    if (readShare(intent)) {
      final WebView web = getBridge().getWebView();
      web.post(new Runnable() {
        @Override
        public void run() {
          web.evaluateJavascript("window.__miatrilCheckShare&&window.__miatrilCheckShare()", null);
        }
      });
    }
  }

  private boolean readShare(Intent intent) {
    if (intent == null || !Intent.ACTION_SEND.equals(intent.getAction())) return false;
    String text = intent.getStringExtra(Intent.EXTRA_TEXT);
    if (text == null || text.length() == 0) return false;
    if (text.length() > 60000) text = text.substring(0, 60000);
    MiAtrilSharePlugin.pending = text;
    intent.removeExtra(Intent.EXTRA_TEXT); // que girar la pantalla no lo vuelva a entregar
    return true;
  }
}
