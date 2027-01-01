package in.anvilapp.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.IBinder;
import android.os.SystemClock;
import androidx.core.app.NotificationCompat;

/**
 * Keeps TYPE_STEP_COUNTER continuously activated. Android explicitly states that this sensor
 * stops counting while no listener is registered, so periodic 4-second samples are not enough.
 */
public final class StepCounterService extends Service implements SensorEventListener {
    private static final String CHANNEL = "anvil_step_counter";
    private static final int NOTIFICATION_ID = 7401;
    private SensorManager sensorManager;
    private boolean registered;
    private long lastWidgetRefresh;

    public static void start(Context context) {
        Intent intent = new Intent(context, StepCounterService.class);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) context.startForegroundService(intent);
        else context.startService(intent);
    }

    public static void stop(Context context) {
        context.stopService(new Intent(context, StepCounterService.class));
    }

    @Override
    public void onCreate() {
        super.onCreate();
        if (!Steps.enabled(this) || !Steps.allowed(this) || !Steps.hasSensor(this)) {
            stopSelf();
            return;
        }
        createChannel();
        startForegroundCompat();
        registerCounter();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (!Steps.enabled(this) || !Steps.allowed(this) || !Steps.hasSensor(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (!registered) registerCounter();
        return registered ? START_STICKY : START_NOT_STICKY;
    }

    private void startForegroundCompat() {
        Intent launch = new Intent(this, MainActivity.class);
        launch.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent content = PendingIntent.getActivity(
            this, 7401, launch,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
        Notification notification = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_anvil)
            .setContentTitle("ANVIL step counting")
            .setContentText("Counting steps in the background")
            .setContentIntent(content)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_SERVICE)
            .setPriority(NotificationCompat.PRIORITY_MIN)
            .build();

        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_HEALTH);
        } else {
            startForeground(NOTIFICATION_ID, notification);
        }
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (manager == null || manager.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel channel = new NotificationChannel(
            CHANNEL, "Step counting", NotificationManager.IMPORTANCE_LOW
        );
        channel.setDescription("Silent ongoing notification while ANVIL counts steps.");
        channel.setSound(null, null);
        channel.enableVibration(false);
        channel.setShowBadge(false);
        manager.createNotificationChannel(channel);
    }

    private void registerCounter() {
        if (registered || !Steps.enabled(this) || !Steps.allowed(this)) return;
        sensorManager = (SensorManager) getSystemService(Context.SENSOR_SERVICE);
        Sensor sensor = sensorManager == null ? null : sensorManager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
        if (sensor == null) {
            stopSelf();
            return;
        }
        registered = sensorManager.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL);
        if (!registered) stopSelf();
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        if (event == null || event.values == null || event.values.length == 0) return;
        long wallNow = System.currentTimeMillis();
        long eventAt = wallNow;
        // Convert the sensor's monotonic event timestamp to wall time. This makes day-boundary
        // allocation more accurate when Android batches sensor delivery during device suspend.
        long ageMs = Math.max(0L, (SystemClock.elapsedRealtimeNanos() - event.timestamp) / 1_000_000L);
        if (ageMs < 86_400_000L) eventAt = wallNow - ageMs;
        Steps.record(this, event.values[0], eventAt);

        if (wallNow - lastWidgetRefresh >= 30000L) {
            lastWidgetRefresh = wallNow;
            Widgets.refreshSteps(this);
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    @Override
    public void onDestroy() {
        if (sensorManager != null && registered) sensorManager.unregisterListener(this);
        registered = false;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
