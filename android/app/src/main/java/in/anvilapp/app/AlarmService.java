package in.anvilapp.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;

/**
 * Rings the alarm: plays the chosen sound on the alarm volume (so it rings on silent), vibrates,
 * and shows a notification with Stop and Snooze that opens the full-screen alarm. Stops by
 * itself after 3 minutes.
 */
public class AlarmService extends Service {

    static final String ACTION_RING = "in.anvilapp.app.RING";
    static final String ACTION_STOP = "in.anvilapp.app.STOP";
    static final String ACTION_SNOOZE = "in.anvilapp.app.SNOOZE";
    static final String CHANNEL = "anvil_alarms";
    static final int NOTE_ID = 4242;
    static AlarmService running;

    private MediaPlayer player;
    private Vibrator vibrator;
    private PowerManager.WakeLock wake;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private String title = "Time to train";
    private String body = "";

    @Override
    public IBinder onBind(Intent i) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String a = intent == null ? ACTION_RING : intent.getAction();
        if (ACTION_STOP.equals(a)) {
            stopRinging();
            return START_NOT_STICKY;
        }
        if (ACTION_SNOOZE.equals(a)) {
            Alarms.snooze(this, title, body);
            stopRinging();
            return START_NOT_STICKY;
        }
        if (intent != null) {
            if (intent.getStringExtra("title") != null) title = intent.getStringExtra("title");
            if (intent.getStringExtra("body") != null) body = intent.getStringExtra("body");
        }
        running = this;
        Notification n = note();
        if (Build.VERSION.SDK_INT >= 29) startForeground(NOTE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(NOTE_ID, n);
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null && wake == null) {
            wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "anvil:alarm");
            wake.acquire(3 * 60 * 1000L + 5000);
        }
        startSound();
        handler.removeCallbacksAndMessages(null);
        handler.postDelayed(this::stopRinging, 3 * 60 * 1000L);
        return START_NOT_STICKY;
    }

    private PendingIntent self(String action, int code) {
        Intent i = new Intent(this, AlarmService.class).setAction(action);
        return PendingIntent.getService(this, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private Notification note() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm != null && nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Training alarms", NotificationManager.IMPORTANCE_HIGH);
            ch.setSound(null, null); // the service plays the sound itself
            ch.enableVibration(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
        Intent full = new Intent(this, AlarmActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION);
        full.putExtra("title", title);
        full.putExtra("body", body);
        PendingIntent fullPi = PendingIntent.getActivity(this, 4300, full, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CHANNEL) : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_stat_anvil)
                .setColor(0xFFFF6324)
                .setContentTitle(title)
                .setContentText(body.isEmpty() ? "Tap to open" : body)
                .setCategory(Notification.CATEGORY_ALARM)
                .setPriority(Notification.PRIORITY_MAX)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(false)
                .setContentIntent(fullPi)
                .setFullScreenIntent(fullPi, true)
                .addAction(new Notification.Action.Builder(null, "Snooze 10 min", self(ACTION_SNOOZE, 4301)).build())
                .addAction(new Notification.Action.Builder(null, "Stop", self(ACTION_STOP, 4302)).build());
        return b.build();
    }

    private void startSound() {
        stopSound();
        String sound = Alarms.prefs(this).getString("sound", "tone:rise");
        player = new MediaPlayer();
        player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
        player.setLooping(true);
        boolean ok = false;
        if (sound.startsWith("content://")) {
            try {
                player.setDataSource(this, Uri.parse(sound));
                player.prepare();
                ok = true;
            } catch (Exception e) {
                player.reset();
                player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
                player.setLooping(true);
            }
        }
        if (!ok) {
            try {
                // a built-in tone (also the fallback when a chosen song can't be opened)
                player.setDataSource(this, Uri.parse("android.resource://" + getPackageName() + "/" + toneRes(sound)));
                player.prepare();
                ok = true;
            } catch (Exception ignored) {}
        }
        if (ok) player.start();
        vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
        if (vibrator != null && vibrator.hasVibrator()) {
            long[] pattern = {0, 600, 600};
            if (Build.VERSION.SDK_INT >= 26) vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0));
            else vibrator.vibrate(pattern, 0);
        }
    }

    static int toneRes(String sound) {
        if ("tone:pulse".equals(sound)) return R.raw.anvil_pulse;
        if ("tone:forge".equals(sound)) return R.raw.anvil_forge;
        return R.raw.anvil_rise;
    }

    private void stopSound() {
        if (player != null) {
            try {
                player.stop();
            } catch (Exception ignored) {}
            player.release();
            player = null;
        }
        if (vibrator != null) vibrator.cancel();
    }

    void stopRinging() {
        handler.removeCallbacksAndMessages(null);
        stopSound();
        if (wake != null && wake.isHeld()) wake.release();
        wake = null;
        running = null;
        if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE);
        else stopForeground(true);
        stopSelf();
        AlarmActivity.closeIfOpen();
    }

    @Override
    public void onDestroy() {
        stopSound();
        if (wake != null && wake.isHeld()) wake.release();
        running = null;
        super.onDestroy();
    }
}
