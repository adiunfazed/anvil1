package in.anvilapp.app;

import android.annotation.SuppressLint;
import android.content.Context;
import android.content.Intent;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import org.json.JSONObject;

/** Runs for the app: location permission, a GPS check before you start, and the run itself (RunService). */
@CapacitorPlugin(
    name = "AnvilRun",
    permissions = {
        @Permission(alias = "location", strings = { "android.permission.ACCESS_FINE_LOCATION", "android.permission.ACCESS_COARSE_LOCATION" }),
        // steps: distance only counts while your feet move (see RunService)
        @Permission(alias = "activity", strings = { "android.permission.ACTIVITY_RECOGNITION" }),
    }
)
public class AnvilRunPlugin extends Plugin {

    private LocationListener probe;
    private float probeAcc = -1;
    private long probeAt = 0;

    private final android.os.Handler main = new android.os.Handler(Looper.getMainLooper());

    /** The run lives on the main thread (GPS fixes arrive there); talk to it there too. */
    private void onMain(Runnable r) {
        main.post(r);
    }

    private String permission() {
        PermissionState s = getPermissionState("location");
        return s == PermissionState.GRANTED ? "granted" : s == PermissionState.DENIED ? "denied" : "prompt";
    }

    private String activity() {
        if (Build.VERSION.SDK_INT < 29) return "granted";
        PermissionState s = getPermissionState("activity");
        return s == PermissionState.GRANTED ? "granted" : s == PermissionState.DENIED ? "denied" : "prompt";
    }

    private boolean gpsOn() {
        LocationManager lm = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
        try {
            return lm != null && lm.isProviderEnabled(LocationManager.GPS_PROVIDER);
        } catch (Exception e) {
            return false;
        }
    }

    @PluginMethod
    public void status(PluginCall call) {
        onMain(() -> statusNow(call));
    }

    private void statusNow(PluginCall call) {
        JSObject r = new JSObject();
        r.put("permission", permission());
        r.put("activity", activity());
        r.put("gps", gpsOn());
        RunService s = RunService.running;
        if (s == null) {
            r.put("state", "idle");
            long age = probeAt > 0 ? SystemClock.elapsedRealtime() - probeAt : -1;
            r.put("acc", probeAcc);
            r.put("fixAge", age);
        } else {
            r.put("state", s.paused() ? "paused" : s.waitingForGps ? "waiting" : "running");
            r.put("startAt", s.startAt);
            r.put("activeMs", s.moving());
            r.put("distance", s.distance);
            r.put("acc", s.lastAcc);
            r.put("fixAge", s.lastFixEl > 0 ? SystemClock.elapsedRealtime() - s.lastFixEl : -1);
            r.put("count", s.points.size());
            r.put("points", s.pointsJson(call.getInt("from", 0)));
        }
        call.resolve(r);
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        boolean loc = permission().equals("granted");
        boolean act = activity().equals("granted");
        if (loc && act) {
            onMain(() -> statusNow(call));
            return;
        }
        if (!loc && Build.VERSION.SDK_INT >= 29) requestPermissionForAliases(new String[] { "location", "activity" }, call, "afterPermission");
        else if (!loc) requestPermissionForAlias("location", call, "afterPermission");
        else requestPermissionForAlias("activity", call, "afterPermission");
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        onMain(() -> statusNow(call));
    }

    @PluginMethod
    public void openLocationSettings(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
        } catch (Exception ignored) {}
        call.resolve();
    }

    /** Listen to GPS while the Start screen is open, so it can say when the signal is good. */
    @SuppressLint("MissingPermission")
    @PluginMethod
    public void warmUp(PluginCall call) {
        onMain(() -> warmUpNow(call));
    }

    @SuppressLint("MissingPermission")
    private void warmUpNow(PluginCall call) {
        if (probe != null || !permission().equals("granted") || RunService.running != null) {
            call.resolve();
            return;
        }
        LocationManager lm = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
        if (lm == null) {
            call.resolve();
            return;
        }
        probe = new LocationListener() {
            @Override
            public void onLocationChanged(Location l) {
                probeAcc = l.hasAccuracy() ? l.getAccuracy() : 99f;
                probeAt = SystemClock.elapsedRealtime();
            }

            @Override
            public void onStatusChanged(String p, int s, Bundle b) {}

            @Override
            public void onProviderEnabled(String p) {}

            @Override
            public void onProviderDisabled(String p) {}
        };
        try {
            lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 0f, probe, Looper.getMainLooper());
        } catch (Exception e) {
            probe = null;
        }
        call.resolve();
    }

    @PluginMethod
    public void coolDown(PluginCall call) {
        onMain(() -> {
            stopProbe();
            call.resolve();
        });
    }

    private void stopProbe() {
        if (probe == null) return;
        LocationManager lm = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
        if (lm != null) {
            try {
                lm.removeUpdates(probe);
            } catch (Exception ignored) {}
        }
        probe = null;
    }

    private void send(String action) {
        Context c = getContext();
        Intent i = new Intent(c, RunService.class).setAction(action);
        if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i);
        else c.startService(i);
    }

    @PluginMethod
    public void start(PluginCall call) {
        if (!permission().equals("granted")) {
            call.reject("location");
            return;
        }
        // Require a fresh usable GPS fix before creating the foreground run service.
        // The service also starts its clock only after it independently receives a valid fix.
        if (!gpsOn() || probeAt <= 0 || SystemClock.elapsedRealtime() - probeAt > 10_000 || probeAcc < 0 || probeAcc > 25) {
            call.reject("gps_lock");
            return;
        }
        onMain(this::stopProbe);
        if (RunService.running == null) {
            //noinspection ResultOfMethodCallIgnored
            RunService.track(getContext()).delete(); // a fresh run, never a leftover
        }
        try {
            send(RunService.ACTION_START);
            call.resolve();
        } catch (Exception e) {
            call.reject("start");
        }
    }

    @PluginMethod
    public void pause(PluginCall call) {
        onMain(() -> {
            RunService s = RunService.running;
            if (s != null) s.pause();
            call.resolve();
        });
    }

    @PluginMethod
    public void resume(PluginCall call) {
        onMain(() -> {
            RunService s = RunService.running;
            if (s != null) s.resume();
            call.resolve();
        });
    }

    /** End the run: everything recorded, and GPS off. */
    @PluginMethod
    public void finish(PluginCall call) {
        onMain(() -> {
            RunService s = RunService.running;
            if (s == null) {
                call.reject("none");
                return;
            }
            JSONObject o = s.finish();
            try {
                call.resolve(JSObject.fromJSONObject(o));
            } catch (Exception e) {
                call.reject("data");
            }
        });
    }

    @PluginMethod
    public void discard(PluginCall call) {
        onMain(() -> {
            RunService s = RunService.running;
            if (s != null) s.stopRun();
            call.resolve();
        });
    }

    @Override
    protected void handleOnPause() {
        stopProbe();
        super.handleOnPause();
    }

    @Override
    protected void handleOnDestroy() {
        stopProbe();
        super.handleOnDestroy();
    }
}
