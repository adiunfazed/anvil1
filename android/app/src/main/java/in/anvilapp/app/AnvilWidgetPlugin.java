package in.anvilapp.app;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** The app hands the home-screen widgets their numbers; the widgets redraw from them. */
@CapacitorPlugin(name = "AnvilWidget")
public class AnvilWidgetPlugin extends Plugin {

    static final String PREFS = "anvil_widget";

    @PluginMethod
    public void update(PluginCall call) {
        Context ctx = getContext();
        SharedPreferences.Editor e = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit();
        e.putString("label", call.getString("label", "TODAY"));
        e.putString("title", call.getString("title", "ANVIL"));
        e.putString("sub", call.getString("sub", ""));
        e.putString("action", call.getString("action", "Open"));
        e.putString("streak", call.getString("streak", ""));
        e.putInt("weekDone", call.getInt("weekDone", 0));
        e.putInt("weekTarget", call.getInt("weekTarget", 3));
        e.putInt("protein", call.getInt("protein", 0));
        e.putInt("proteinTarget", call.getInt("proteinTarget", 0));
        e.apply();
        Widgets.refreshAll(ctx);
        call.resolve();
    }
}
