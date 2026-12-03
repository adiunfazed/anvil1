package in.anvilapp.app;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import com.getcapacitor.JSObject;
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
        e.putInt("kcal", call.getInt("kcal", 0));
        e.putInt("kcalTarget", call.getInt("kcalTarget", 0));
        e.putInt("water", call.getInt("water", 0));
        e.putString("waterDate", call.getString("waterDate", ""));
        e.putInt("waterTarget", call.getInt("waterTarget", 0));
        e.apply();
        Widgets.refreshAll(ctx);
        call.resolve();
    }

    /** Water added from the widget since the app last looked; clears the queue. */
    @PluginMethod
    public void takeWater(PluginCall call) {
        SharedPreferences p = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        String q = p.getString("pendingWater", "[]");
        p.edit().putString("pendingWater", "[]").apply();
        JSObject r = new JSObject();
        try {
            r.put("items", new com.getcapacitor.JSArray(q));
        } catch (Exception e) {
            r.put("items", new com.getcapacitor.JSArray());
        }
        call.resolve(r);
    }

    /** Can this launcher add a widget from inside the app? (Android 8+, most launchers.) */
    @PluginMethod
    public void canPin(PluginCall call) {
        JSObject r = new JSObject();
        r.put("value", Build.VERSION.SDK_INT >= 26 && AppWidgetManager.getInstance(getContext()).isRequestPinAppWidgetSupported());
        call.resolve(r);
    }

    /** Ask the launcher to put one widget on the home screen. kind: today, week, protein, water, calories, steps, stepsWeek, stepsBar. */
    @PluginMethod
    public void pin(PluginCall call) {
        String kind = call.getString("kind", "today");
        Class<?> k;
        switch (kind) {
            case "week": k = Widgets.WeekWidget.class; break;
            case "protein": k = Widgets.ProteinWidget.class; break;
            case "water": k = Widgets.WaterWidget.class; break;
            case "calories": k = Widgets.CaloriesWidget.class; break;
            case "steps": k = Widgets.StepsRingWidget.class; break;
            case "stepsWeek": k = Widgets.StepsWeekWidget.class; break;
            case "stepsBar": k = Widgets.StepsBarWidget.class; break;
            default: k = Widgets.TodayWidget.class;
        }
        Context ctx = getContext();
        AppWidgetManager m = AppWidgetManager.getInstance(ctx);
        boolean ok = Build.VERSION.SDK_INT >= 26 && m.isRequestPinAppWidgetSupported() && m.requestPinAppWidget(new ComponentName(ctx, k), null, null);
        JSObject r = new JSObject();
        r.put("value", ok);
        call.resolve(r);
    }
}
