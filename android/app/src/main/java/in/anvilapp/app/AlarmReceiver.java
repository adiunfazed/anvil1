package in.anvilapp.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

/** An alarm went off (start ringing), or the phone restarted (restore the alarms). */
public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent intent) {
        String a = intent.getAction();
        if (Alarms.ACTION_FIRE.equals(a)) {
            Intent s = new Intent(c, AlarmService.class).setAction(AlarmService.ACTION_RING);
            s.putExtra("title", intent.getStringExtra("title"));
            s.putExtra("body", intent.getStringExtra("body"));
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(s);
            else c.startService(s);
        } else if (Intent.ACTION_BOOT_COMPLETED.equals(a) || "android.intent.action.MY_PACKAGE_REPLACED".equals(a)
                || "android.intent.action.TIME_SET".equals(a) || "android.intent.action.TIMEZONE_CHANGED".equals(a)) {
            Alarms.restore(c);
        }
    }
}
