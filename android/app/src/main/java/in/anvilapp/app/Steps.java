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
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import com.google.android.gms.location.ActivityRecognition;
import com.google.android.gms.location.ActivityTransition;
import com.google.android.gms.location.ActivityTransitionEvent;
import com.google.android.gms.location.ActivityTransitionRequest;
import com.google.android.gms.location.ActivityTransitionResult;
import com.google.android.gms.location.DetectedActivity;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Iterator;
import java.util.Locale;
import org.json.JSONObject;

/**
 * Steps, from the phone's own step-counter chip (the same one Health apps read). The chip counts
 * all day by itself at almost no battery cost; ANVIL only reads its running total now and then
 * (once an hour, around midnight, when the app or a widget opens) and turns the differences into
 * steps per day. Nothing runs in the background between readings.
 *
 * The chip's total starts from 0 when the phone restarts; a reading lower than the last one means
 * a restart, so everything on the counter since then is new steps.
 *
 * The chip also counts a shaken phone or a bumpy bus ride. Android's activity detection (the same
 * "Physical activity" permission, as Google Fit uses) says when you're walking, running, still or
 * in a vehicle, and StepGate keeps only the steps taken while walking or running. The same changes
 * are when the steps widgets refresh.
 */
public final class Steps {

    private Steps() {}

    static final String PREFS = "anvil_steps";
    static final String ACTION_TICK = "in.anvilapp.app.STEPS_TICK";
    static final String ACTION_MIDNIGHT = "in.anvilapp.app.STEPS_MIDNIGHT";
    static final String ACTION_ACTIVITY = "in.anvilapp.app.STEPS_ACTIVITY";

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

    /** What activity detection last said (StepGate.MOVING, STILL, RIDING), or UNKNOWN before it has said anything. */
    static int state(SharedPreferences p) {
        return p.getInt("act", StepGate.UNKNOWN);
    }

    static JSONObject hist(SharedPreferences p) {
        try {
            return new JSONObject(p.getString("hist", "{}"));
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
                if (rebooted || delta < 0) delta = raw; // the phone restarted: the counter began again at 0
                if (delta > 120000) delta = 0; // impossible in one gap: a faulty reading
                // keep only the steps taken while walking or running (a change of activity since the last reading shares them by time)
                int was = state(p);
                int next = p.getInt("actNext", -1);
                long lastElPrev = rebooted ? 0L : p.getLong("lastEl", 0L);
                int steps = StepGate.real(delta, was, next < 0 ? was : next, lastElPrev, el, p.getLong("actNextEl", el));
                if (steps > 0) {
                    long mid = midnight(now);
                    if (lastAt > 0 && lastAt < mid && now > lastAt) {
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
        applyChange(p, ed);
        ed.apply();
    }

    /** A change of activity waiting for the next reading becomes the current one. */
    static void applyChange(SharedPreferences p, SharedPreferences.Editor ed) {
        int next = p.getInt("actNext", -1);
        if (next >= 0) ed.putInt("act", next).putInt("actNext", -1);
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

    /** Read the chip once (it reports its total as soon as it's listened to), then stop. */
    static void sample(Context c, Runnable done) {
        Handler main = new Handler(Looper.getMainLooper());
        if (!enabled(c) || !allowed(c)) {
            main.post(done);
            return;
        }
        SensorManager sm = (SensorManager) c.getSystemService(Context.SENSOR_SERVICE);
        Sensor s = sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
        if (s == null) {
            main.post(done);
            return;
        }
        final boolean[] finished = {false};
        final SensorEventListener[] ref = new SensorEventListener[1];
        final Runnable finish = () -> {
            if (finished[0]) return;
            finished[0] = true;
            try {
                sm.unregisterListener(ref[0]);
            } catch (Exception ignored) {}
            done.run();
        };
        ref[0] = new SensorEventListener() {
            @Override
            public void onSensorChanged(SensorEvent e) {
                if (finished[0]) return;
                record(c, e.values[0], System.currentTimeMillis());
                finish.run();
            }

            @Override
            public void onAccuracyChanged(Sensor sensor, int accuracy) {}
        };
        try {
            sm.registerListener(ref[0], s, SensorManager.SENSOR_DELAY_NORMAL, 0, main);
        } catch (Exception e) {
            main.post(finish);
            return;
        }
        // some chips only report on the next step: don't wait for long
        main.postDelayed(finish, 4000);
    }

    /**
     * Readings that don't wake the phone: every 15 minutes, delivered the moment the screen is on
     * anyway (so a widget you look at is fresh), and one just after midnight that does wake it, so
     * days split cleanly. Plus activity detection (walking, still, in a vehicle).
     */
    static void schedule(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent often = pending(c, ACTION_TICK, 7801);
        PendingIntent night = pending(c, ACTION_MIDNIGHT, 7802);
        if (!enabled(c)) {
            am.cancel(often);
            am.cancel(night);
            watchActivity(c, false);
            return;
        }
        long now = System.currentTimeMillis();
        am.setInexactRepeating(AlarmManager.RTC, now + AlarmManager.INTERVAL_FIFTEEN_MINUTES, AlarmManager.INTERVAL_FIFTEEN_MINUTES, often);
        long next = midnight(now) + 86400000L + 60000L; // 00:01
        am.setWindow(AlarmManager.RTC_WAKEUP, next, 10 * 60000L, night);
        watchActivity(c, true);
    }

    /** Ask Android to tell us when you start/stop walking, running, riding or being still. */
    static void watchActivity(Context c, boolean on) {
        Intent i = new Intent(c, Tick.class).setAction(ACTION_ACTIVITY);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
        PendingIntent pi = PendingIntent.getBroadcast(c, 7803, i, flags);
        try {
            if (!on || !allowed(c)) {
                ActivityRecognition.getClient(c).removeActivityTransitionUpdates(pi);
                return;
            }
            java.util.List<ActivityTransition> list = new java.util.ArrayList<>();
            int[] types = { DetectedActivity.IN_VEHICLE, DetectedActivity.ON_BICYCLE, DetectedActivity.WALKING, DetectedActivity.RUNNING, DetectedActivity.STILL };
            for (int t : types) {
                list.add(new ActivityTransition.Builder().setActivityType(t).setActivityTransition(ActivityTransition.ACTIVITY_TRANSITION_ENTER).build());
                list.add(new ActivityTransition.Builder().setActivityType(t).setActivityTransition(ActivityTransition.ACTIVITY_TRANSITION_EXIT).build());
            }
            ActivityRecognition.getClient(c).requestActivityTransitionUpdates(new ActivityTransitionRequest(list), pi);
        } catch (Throwable ignored) {
            // no Google Play services on this phone: steps still count, just without the vehicle filter
        }
    }

    private static PendingIntent pending(Context c, String action, int code) {
        Intent i = new Intent(c, Tick.class).setAction(action);
        return PendingIntent.getBroadcast(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** The regular readings, activity changes, and after a restart or an app update. */
    public static class Tick extends BroadcastReceiver {
        @Override
        public void onReceive(Context c, Intent intent) {
            Context app = c.getApplicationContext();
            String a = intent.getAction();
            if (!enabled(app)) return;
            if (Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a) || ACTION_MIDNIGHT.equals(a)) schedule(app);
            // the activity changed: note the new one; the next reading shares its steps by time (StepGate)
            if (ACTION_ACTIVITY.equals(a) && ActivityTransitionResult.hasResult(intent)) {
                ActivityTransitionResult res = ActivityTransitionResult.extractResult(intent);
                int next = -1;
                long at = 0;
                if (res != null) for (ActivityTransitionEvent e : res.getTransitionEvents()) {
                    int t = e.getActivityType();
                    boolean enter = e.getTransitionType() == ActivityTransition.ACTIVITY_TRANSITION_ENTER;
                    int n = -1;
                    if (t == DetectedActivity.WALKING || t == DetectedActivity.RUNNING) n = enter ? StepGate.MOVING : StepGate.STILL;
                    else if (t == DetectedActivity.IN_VEHICLE || t == DetectedActivity.ON_BICYCLE) n = enter ? StepGate.RIDING : StepGate.STILL;
                    else if (t == DetectedActivity.STILL && enter) n = StepGate.STILL;
                    if (n >= 0) {
                        next = n;
                        at = e.getElapsedRealTimeNanos() / 1000000L;
                    }
                }
                if (next >= 0) prefs(app).edit().putInt("actNext", next).putLong("actNextEl", at).apply();
            }
            final PendingResult r = goAsync();
            sample(app, () -> {
                // no reading came (some chips only report on a step): the change still takes effect
                SharedPreferences p = prefs(app);
                if (p.getInt("actNext", -1) >= 0) {
                    SharedPreferences.Editor ed = p.edit();
                    applyChange(p, ed);
                    ed.apply();
                }
                Widgets.refreshSteps(app);
                r.finish();
            });
        }
    }
}
