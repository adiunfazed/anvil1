package in.anvilapp.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.SystemClock;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Iterator;
import java.util.Locale;
import org.json.JSONObject;

/**
 * Steps, from the phone's built-in step-counter chip. StepCounterService keeps the sensor
 * continuously registered in the background, as required by Android, and persists its cumulative
 * deltas into local daily totals.
 *
 * The chip's total starts from 0 when the phone restarts; a reading lower than the last one means
 * a restart, so everything on the counter since then is new steps.
 *
 * ANVIL records the full step-counter delta reported by Android. It does not apply a second
 * activity filter, because that filter can discard genuine steps and make the total disagree
 * with the phone's own health counter.
 */
public final class Steps {

    private Steps() {}

    static final String PREFS = "anvil_steps";
    static final String ACTION_TICK = "in.anvilapp.app.STEPS_TICK";
    static final String ACTION_MIDNIGHT = "in.anvilapp.app.STEPS_MIDNIGHT";

    private static final int KEEP_DAYS = 60;

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static String day(long t) {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date(t));
    }

    static long midnight(long t) {
        Calendar k = Calendar.getInstance();
        k.setTimeInMillis(t);
        k.set(Calendar.HOUR_OF_DAY, 0);
        k.set(Calendar.MINUTE, 0);
        k.set(Calendar.SECOND, 0);
        k.set(Calendar.MILLISECOND, 0);
        return k.getTimeInMillis();
    }

    static boolean hasSensor(Context c) {
        SensorManager sm = (SensorManager) c.getSystemService(Context.SENSOR_SERVICE);
        return sm != null && sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER) != null;
    }

    /** Android 10+ asks for "Physical activity"; older phones need no permission. */
    static boolean allowed(Context c) {
        if (Build.VERSION.SDK_INT < 29) return true;
        return c.checkSelfPermission("android.permission.ACTIVITY_RECOGNITION") == PackageManager.PERMISSION_GRANTED;
    }

    /** On after the user switched steps on in the app (so nothing reads the sensor before that). */
    static boolean enabled(Context c) {
        return prefs(c).getBoolean("on", false);
    }

    static JSONObject hist(SharedPreferences p) {
        try {
            String key = p.getBoolean("health_source", false) ? "health_hist" : "hist"; // migrate prior v6.21 history on first native enable
            return new JSONObject(p.getString(key, "{}"));
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    static int stepsOn(Context c, String d) {
        return hist(prefs(c)).optInt(d, 0);
    }

    /** Turn one reading of the chip's total into steps per day. */
    static synchronized void record(Context c, float raw, long now) {
        SharedPreferences p = prefs(c);
        JSONObject h = hist(p);
        float lastRaw = p.getFloat("lastRaw", -1f);
        long lastAt = p.getLong("lastAt", 0L);
        String today = day(now);
        long el = SystemClock.elapsedRealtime(); // time since the phone started; clock changes don't move it
        // a restart since the last reading (the counter began again at 0), even if it has already passed the old total
        boolean rebooted = el < p.getLong("lastEl", 0L);
        try {
            if (lastRaw < 0) {
                // first reading: only the starting point. What the chip counted before Steps was on
                // can't be checked against activity, so none of it is added.
            } else {
                float delta = raw - lastRaw;
                boolean counterReset = rebooted || delta < 0;
                if (counterReset) delta = raw; // the phone restarted or the sensor counter reset
                if (delta > 120000) delta = 0; // impossible in one gap: a faulty reading
                // Use Android's full step-counter delta. Filtering by activity transitions
                // caused ANVIL to undercount compared with the phone's own step counter.
                int steps = Math.round(delta);
                if (steps > 0) {
                    long mid = midnight(now);
                    if (!counterReset && lastAt > 0 && lastAt < mid && now > lastAt) {
                        // the gap crossed midnight: share the steps by time between the two days
                        int before = Math.round(steps * (float) (mid - lastAt) / (float) (now - lastAt));
                        String prev = day(lastAt);
                        h.put(prev, h.optInt(prev, 0) + before);
                        h.put(today, h.optInt(today, 0) + (steps - before));
                    } else {
                        h.put(today, h.optInt(today, 0) + steps);
                    }
                }
            }
            prune(h, now);
        } catch (Exception ignored) {}
        SharedPreferences.Editor ed = p.edit().putFloat("lastRaw", raw).putLong("lastAt", now).putLong("lastEl", el).putString("hist", h.toString());
        ed.apply();
    }

    private static void prune(JSONObject h, long now) {
        String oldest = day(now - KEEP_DAYS * 86400000L);
        Iterator<String> it = h.keys();
        java.util.List<String> drop = new java.util.ArrayList<>();
        while (it.hasNext()) {
            String k = it.next();
            if (k.compareTo(oldest) < 0) drop.add(k);
        }
        for (String k : drop) h.remove(k);
    }

    /** The sensor is held by StepCounterService; cancel legacy periodic sampling alarms. */
    static void schedule(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        am.cancel(pending(c, ACTION_TICK, 7801));
        am.cancel(pending(c, ACTION_MIDNIGHT, 7802));
    }

    private static PendingIntent pending(Context c, String action, int code) {
        Intent i = new Intent(c, Tick.class).setAction(action);
        return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Restore the continuous sensor listener after reboot or app replacement. */
    public static class Tick extends BroadcastReceiver {
        @Override
        public void onReceive(Context c, Intent intent) {
            Context app = c.getApplicationContext();
            if (!enabled(app) || !allowed(app) || !hasSensor(app)) return;
            String action = intent == null ? null : intent.getAction();
            if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
                try { StepCounterService.start(app); } catch (RuntimeException ignored) {
                    // The next visible app launch retries the service start.
                }
            }
        }
    }

}
