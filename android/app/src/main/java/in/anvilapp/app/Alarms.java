package in.anvilapp.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Training alarms: real alarm-clock alarms (AlarmManager.setAlarmClock), so they fire on time,
 * wake the phone and ring even on silent. The list is kept so a restart can restore it.
 */
public final class Alarms {

    private Alarms() {}

    static final String PREFS = "anvil_alarm";
    static final String ACTION_FIRE = "in.anvilapp.app.ALARM_FIRE";
    static final int SNOOZE_ID = 9900;
    static final int MAX = 40;

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static PendingIntent fireIntent(Context c, int id, String title, String body) {
        Intent i = new Intent(c, AlarmReceiver.class).setAction(ACTION_FIRE);
        i.putExtra("id", id);
        i.putExtra("title", title);
        i.putExtra("body", body);
        return PendingIntent.getBroadcast(c, 7000 + id, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void setOne(Context c, int id, long at, String title, String body) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent fire = fireIntent(c, id, title, body);
        boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
        if (exact) {
            Intent show = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            PendingIntent showPi = PendingIntent.getActivity(c, 7999, show, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, showPi), fire);
        } else {
            // exact alarms not allowed on this phone: closest the system permits
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, fire);
        }
    }

    static void cancelOne(Context c, int id) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(fireIntent(c, id, "", ""));
    }

    /** Replace every scheduled training alarm with this list ([{id, at, title, body}]). */
    static void replace(Context c, JSONArray list) {
        SharedPreferences p = prefs(c);
        try {
            JSONArray old = new JSONArray(p.getString("list", "[]"));
            for (int i = 0; i < old.length(); i++) cancelOne(c, old.getJSONObject(i).optInt("id"));
        } catch (Exception ignored) {}
        JSONArray kept = new JSONArray();
        long now = System.currentTimeMillis();
        for (int i = 0; i < list.length() && kept.length() < MAX; i++) {
            JSONObject a = list.optJSONObject(i);
            if (a == null) continue;
            long at = a.optLong("at");
            int id = a.optInt("id");
            if (at <= now + 5000 || id <= 0 || id >= SNOOZE_ID) continue;
            setOne(c, id, at, a.optString("title", "Time to train"), a.optString("body", ""));
            kept.put(a);
        }
        p.edit().putString("list", kept.toString()).apply();
    }

    /** After a restart, the system forgets alarms: set the future ones again. */
    static void restore(Context c) {
        try {
            JSONArray list = new JSONArray(prefs(c).getString("list", "[]"));
            replace(c, list);
        } catch (Exception ignored) {}
    }

    static void snooze(Context c, String title, String body) {
        setOne(c, SNOOZE_ID, System.currentTimeMillis() + 10 * 60 * 1000L, title, body);
    }
}
