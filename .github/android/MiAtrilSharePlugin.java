package app.miatril;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// Guarda el texto recibido por "Compartir" hasta que la web lo pide con take().
@CapacitorPlugin(name = "MiAtrilShare")
public class MiAtrilSharePlugin extends Plugin {
  static volatile String pending = "";

  @PluginMethod
  public void take(PluginCall call) {
    JSObject result = new JSObject();
    result.put("text", pending);
    pending = "";
    call.resolve(result);
  }
}
