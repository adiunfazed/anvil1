package in.anvilapp.app;

import android.annotation.SuppressLint;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.SystemClock;
import java.io.File;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * A run in progress: GPS distance, moving time and the route, kept going with the screen off by
 * a foreground service (Android shows its notification, with the numbers and Pause). GPS is on
 * only between Start and Finish.
 *
 * Accuracy: fixes worse than 25 m are skipped, tiny moves inside the GPS's own error don't count
 * (standing still doesn't add distance), and jumps faster than a sprinter are treated as glitches.
 */
public class RunService extends Service {

    static final String ACTION_START = "in.anvilapp.app.RUN_START";
    static final String ACTION_PAUSE = "in.anvilapp.app.RUN_PAUSE";
    static final String ACTION_RESUME = "in.anvilapp.app.RUN_RESUME";
    static final String ACTION_STOP = "in.anvilapp.app.RUN_STOP";
    static final String CHANNEL = "anvil_run";
    static final int NOTE_ID = 7400;
    static final float MAX_ACC = 25f;
    static final float MAX_SPEED = 12f; // m/s, about 1:23 per km

    static volatile RunService running;

    // the run (read by the plugin from the main thread; written on the main thread)
    long startAt = 0;
    long activeMs = 0;
    long resumedEl = -1; // when the clock last started (elapsedRealtime), or -1 while paused
    double distance = 0;
    final List<double[]> points = new ArrayList<>(); // [lat, lng, moving ms at that point]
    float lastAcc = -1;
    long lastFixEl = 0;

    private Location anchor;
    private int glitches = 0;
    private LocationManager lm;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private long lastSave = 0;

    private final LocationListener listener = new LocationListener() {
        @Override
        public void onLocationChanged(Location l) {
            onFix(l);
        }

        @Override
        public void onStatusChanged(String p, int s, Bundle b) {}

        @Override
        public void onProviderEnabled(String p) {}

        @Override
        public void onProviderDisabled(String p) {}
    };

    @Override
    public IBinder onBind(Intent i) {
        return null;
    }

    boolean paused() {
        return resumedEl < 0;
    }

    long moving() {
        return activeMs + (resumedEl >= 0 ? SystemClock.elapsedRealtime() - resumedEl : 0);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String a = intent == null ? null : intent.getAction();
        if (ACTION_STOP.equals(a)) {
            stopRun();
            return START_NOT_STICKY;
        }
        if (running == null) {
            running = this;
            if (!restore()) {
                startAt = System.currentTimeMillis();
                activeMs = 0;
                resumedEl = SystemClock.elapsedRealtime();
            }
            foreground();
            listen();
            tick();
        }
        if (ACTION_PAUSE.equals(a)) pause();
        else if (ACTION_RESUME.equals(a)) resume();
        return START_STICKY;
    }

    void pause() {
        if (paused()) return;
        activeMs = moving();
        resumedEl = -1;
        save(true);
        notifyNow();
    }

    void resume() {
        if (!paused()) return;
        resumedEl = SystemClock.elapsedRealtime();
        anchor = null; // where you are now is the new start: no distance across the pause
        save(true);
        notifyNow();
    }

    @SuppressLint("MissingPermission")
    private void listen() {
        lm = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        if (lm == null) return;
        try {
            lm.requestLocationUpdates(LocationManager.GPS_PROVIDER, 1000L, 0f, listener, Looper.getMainLooper());
        } catch (Exception ignored) {}
    }

    void onFix(Location l) {
        float acc = l.hasAccuracy() ? l.getAccuracy() : 99f;
        lastAcc = acc;
        lastFixEl = SystemClock.elapsedRealtime();
        if (paused() || acc > MAX_ACC) return;
        if (anchor == null) {
            anchor = l;
            points.add(new double[] { l.getLatitude(), l.getLongitude(), moving() });
            return;
        }
        float d = anchor.distanceTo(l);
        double dt = Math.max(0.5, (l.getElapsedRealtimeNanos() - anchor.getElapsedRealtimeNanos()) / 1e9);
        if (d / dt > MAX_SPEED) {
            // a glitch; if it keeps happening, the old point is stale: start again from here, adding nothing
            if (++glitches >= 15) {
                anchor = l;
                glitches = 0;
            }
            return;
        }
        glitches = 0;
        float anchorAcc = anchor.hasAccuracy() ? anchor.getAccuracy() : acc;
        float min = Math.max(4f, (acc + anchorAcc) / 3f);
        if (d < min) return; // inside the GPS's own wobble: not a real move
        distance += d;
        anchor = l;
        points.add(new double[] { l.getLatitude(), l.getLongitude(), moving() });
        save(false);
    }

    private void tick() {
        handler.removeCallbacksAndMessages(null);
        handler.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (running != RunService.this) return;
                notifyNow();
                handler.postDelayed(this, 5000);
            }
        }, 5000);
    }

    static String clock(long ms) {
        long s = ms / 1000;
        long h = s / 3600;
        return h > 0 ? String.format(Locale.US, "%d:%02d:%02d", h, (s % 3600) / 60, s % 60) : String.format(Locale.US, "%d:%02d", s / 60, s % 60);
    }

    private PendingIntent self(String action, int code) {
        Intent i = new Intent(this, RunService.class).setAction(action);
        return PendingIntent.getService(this, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification note() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm != null && nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Run in progress", NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(Intent.ACTION_VIEW, Uri.parse("anvil://run"), this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPi = PendingIntent.getActivity(this, 7401, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        String km = String.format(Locale.US, "%.2f km", distance / 1000.0);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_stat_anvil)
                .setColor(0xFFFF6324)
                .setContentTitle(paused() ? "Run paused" : "Running")
                .setContentText(km + "  ·  " + clock(moving()))
                .setCategory(Notification.CATEGORY_WORKOUT)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(openPi)
                .addAction(new Notification.Action.Builder(null, paused() ? "Resume" : "Pause", self(paused() ? ACTION_RESUME : ACTION_PAUSE, 7402)).build());
        return b.build();
    }

    private void foreground() {
        Notification n = note();
        if (Build.VERSION.SDK_INT >= 29) startForeground(NOTE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
        else startForeground(NOTE_ID, n);
    }

    private void notifyNow() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            try {
                nm.notify(NOTE_ID, note());
            } catch (Exception ignored) {}
        }
    }

    // ---------- kept on disk, so a run survives Android closing the app ----------

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences("anvil_run", Context.MODE_PRIVATE);
    }

    static File track(Context c) {
        return new File(c.getFilesDir(), "run_track.json");
    }

    JSONObject toJson(boolean withPoints) {
        JSONObject o = new JSONObject();
        try {
            o.put("startAt", startAt);
            o.put("activeMs", moving());
            o.put("distance", distance);
            o.put("paused", paused());
            if (withPoints) o.put("points", pointsJson(0));
        } catch (Exception ignored) {}
        return o;
    }

    JSONArray pointsJson(int from) {
        JSONArray a = new JSONArray();
        for (int i = Math.max(0, from); i < points.size(); i++) {
            double[] p = points.get(i);
            JSONArray q = new JSONArray();
            try {
                q.put(Math.round(p[0] * 1e6) / 1e6);
                q.put(Math.round(p[1] * 1e6) / 1e6);
                q.put((long) p[2]);
            } catch (Exception ignored) {}
            a.put(q);
        }
        return a;
    }

    private void save(boolean now) {
        long t = SystemClock.elapsedRealtime();
        if (!now && t - lastSave < 15000) return;
        lastSave = t;
        try (FileOutputStream f = new FileOutputStream(track(this))) {
            f.write(toJson(true).toString().getBytes(StandardCharsets.UTF_8));
        } catch (Exception ignored) {}
    }

    private boolean restore() {
        File f = track(this);
        if (!f.exists()) return false;
        try {
            byte[] b = new byte[(int) f.length()];
            try (java.io.FileInputStream in = new java.io.FileInputStream(f)) {
                int off = 0;
                while (off < b.length) {
                    int n = in.read(b, off, b.length - off);
                    if (n < 0) break;
                    off += n;
                }
            }
            JSONObject o = new JSONObject(new String(b, StandardCharsets.UTF_8));
            startAt = o.optLong("startAt", System.currentTimeMillis());
            activeMs = o.optLong("activeMs", 0);
            distance = o.optDouble("distance", 0);
            resumedEl = o.optBoolean("paused", false) ? -1 : SystemClock.elapsedRealtime();
            JSONArray a = o.optJSONArray("points");
            points.clear();
            if (a != null) for (int i = 0; i < a.length(); i++) {
                JSONArray q = a.getJSONArray(i);
                points.add(new double[] { q.getDouble(0), q.getDouble(1), q.getDouble(2) });
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    /** Finish: the run as it stands, then everything stops and the saved copy is removed. */
    JSONObject finish() {
        if (!paused()) {
            activeMs = moving();
            resumedEl = -1;
        }
        JSONObject o = toJson(true);
        try {
            o.put("endAt", System.currentTimeMillis());
        } catch (Exception ignored) {}
        stopRun();
        return o;
    }

    void stopRun() {
        handler.removeCallbacksAndMessages(null);
        if (lm != null) {
            try {
                lm.removeUpdates(listener);
            } catch (Exception ignored) {}
        }
        //noinspection ResultOfMethodCallIgnored
        track(this).delete();
        running = null;
        if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE);
        else stopForeground(true);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        if (running == this) {
            // Android is closing the service mid-run: keep what we have; START_STICKY brings it back
            save(true);
            running = null;
        }
        handler.removeCallbacksAndMessages(null);
        if (lm != null) {
            try {
                lm.removeUpdates(listener);
            } catch (Exception ignored) {}
        }
        super.onDestroy();
    }
}
