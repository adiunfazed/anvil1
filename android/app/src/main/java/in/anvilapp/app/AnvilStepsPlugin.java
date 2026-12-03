package in.anvilapp.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONObject;

/** Steps for the app: switch on (asks for Physical activity), daily totals, a live count while the app is open. */
@CapacitorPlugin(name = "AnvilSteps", permissions = { @Permission(alias = "activity", strings = { "android.permission.ACTIVITY_RECOGNITION" }) })
public class AnvilStepsPlugin extends Plugin {

    private SensorEventListener live;
    private long lastWrite = 0;

    private String permission() {
        if (Build.VERSION.SDK_INT < 29) return "granted";
        PermissionState s = getPermissionState("activity");
        return s == PermissionState.GRANTED ? "granted" : s == PermissionState.DENIED ? "denied" : "prompt";
    }

    private JSObject state() {
        Context c = getContext();
        JSObject r = new JSObject();
        r.put("sensor", Steps.hasSensor(c));
        r.put("permission", permission());
        r.put("on", Steps.enabled(c));
        JSONObject h = Steps.hist(Steps.prefs(c));
        JSArray days = new JSArray();
        long now = System.currentTimeMillis();
        for (int i = 29; i >= 0; i--) {
            String d = Steps.day(now - i * 86400000L);
            JSObject o = new JSObject();
            o.put("date", d);
            o.put("steps", h.optInt(d, 0));
            days.put(o);
        }
        r.put("days", days);
        r.put("since", Steps.prefs(c).getLong("since", 0L));
        return r;
    }

    @PluginMethod
    public void status(PluginCall call) {
        Context c = getContext();
        Steps.sample(c, () -> call.resolve(state()));
    }

    @PluginMethod
    public void enable(PluginCall call) {
        if (!Steps.hasSensor(getContext())) {
            call.resolve(state());
            return;
        }
        if (permission().equals("granted")) turnOn(call);
        else requestPermissionForAlias("activity", call, "afterPermission");
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        if (permission().equals("granted")) turnOn(call);
        else call.resolve(state());
    }

    private void turnOn(PluginCall call) {
        Context c = getContext();
        SharedPreferences p = Steps.prefs(c);
        if (!p.getBoolean("on", false)) {
            // start fresh from this moment: only steps from now on count
            p.edit().putBoolean("on", true).putFloat("lastRaw", -1f).putLong("lastAt", 0L).putLong("lastEl", 0L).putLong("since", System.currentTimeMillis()).apply();
        }
        Steps.schedule(c);
        Steps.sample(c, () -> {
            Widgets.refreshSteps(c);
            call.resolve(state());
        });
    }

    @PluginMethod
    public void disable(PluginCall call) {
        Context c = getContext();
        stopLive();
        Steps.prefs(c).edit().putBoolean("on", false).apply();
        Steps.schedule(c);
        Widgets.refreshSteps(c);
        call.resolve(state());
    }

    /** What the widgets need to show progress and distance. */
    @PluginMethod
    public void setGoal(PluginCall call) {
        Context c = getContext();
        int goal = Math.max(1000, Math.min(50000, call.getInt("goal", 8000)));
        float stride = Math.max(0.4f, Math.min(1.2f, call.getFloat("strideM", 0.72f)));
        Steps.prefs(c).edit().putInt("goal", goal).putFloat("strideM", stride).apply();
        Widgets.refreshSteps(c);
        call.resolve();
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (Exception ignored) {}
        call.resolve();
    }

    /** A live count while the app is on screen. Stops when the app goes to the background. */
    @PluginMethod
    public void watch(PluginCall call) {
        Context c = getContext();
        if (live != null || !Steps.enabled(c) || !Steps.allowed(c)) {
            call.resolve();
            return;
        }
        SensorManager sm = (SensorManager) c.getSystemService(Context.SENSOR_SERVICE);
        Sensor s = sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
        if (s == null) {
            call.resolve();
            return;
        }
        live = new SensorEventListener() {
            @Override
            public void onSensorChanged(SensorEvent e) {
                long now = System.currentTimeMillis();
                SharedPreferences p = Steps.prefs(c);
                float lastRaw = p.getFloat("lastRaw", -1f);
                String today = Steps.day(now);
                // write to the log every 20 s (or on a new day); between writes, add what's on the counter since
                if (lastRaw < 0 || now - lastWrite > 20000 || !today.equals(Steps.day(p.getLong("lastAt", now)))) {
                    Steps.record(c, e.values[0], now);
                    lastWrite = now;
                    Widgets.refreshSteps(c);
                    lastRaw = e.values[0];
                }
                // between writes, show only what StepGate would keep (nothing while still or riding, at most a sprint's cadence)
                long el = android.os.SystemClock.elapsedRealtime();
                int st = Steps.state(p);
                float extra = StepGate.real(e.values[0] - lastRaw, st, st, p.getLong("lastEl", el), el, el);
                JSObject o = new JSObject();
                o.put("date", today);
                o.put("steps", Steps.stepsOn(c, today) + (extra > 0 && extra < 20000 ? Math.round(extra) : 0));
                o.put("moving", st == StepGate.MOVING || st == StepGate.UNKNOWN);
                notifyListeners("change", o);
            }

            @Override
            public void onAccuracyChanged(Sensor sensor, int accuracy) {}
        };
        sm.registerListener(live, s, SensorManager.SENSOR_DELAY_NORMAL);
        call.resolve();
    }

    @PluginMethod
    public void unwatch(PluginCall call) {
        stopLive();
        call.resolve();
    }

    private void stopLive() {
        if (live == null) return;
        SensorManager sm = (SensorManager) getContext().getSystemService(Context.SENSOR_SERVICE);
        if (sm != null) sm.unregisterListener(live);
        live = null;
    }

    @Override
    protected void handleOnPause() {
        stopLive();
        super.handleOnPause();
    }

    @Override
    protected void handleOnDestroy() {
        stopLive();
        super.handleOnDestroy();
    }
}
