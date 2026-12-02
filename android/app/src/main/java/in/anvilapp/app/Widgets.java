package in.anvilapp.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.RectF;
import android.net.Uri;
import android.widget.RemoteViews;

/** ANVIL's home-screen widgets: Today, This week, Protein, Water and Calories. */
public final class Widgets {

    private Widgets() {}

    static final int HEAT = 0xFFFF6324;
    static final int TRACK = 0xFF38383A;
    static final int FOOD = 0xFF30D158;
    static final int WATER = 0xFF0A84FF;

    static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(AnvilWidgetPlugin.PREFS, Context.MODE_PRIVATE);
    }

    /** Opens the app; anvil://start also opens today's workout. */
    static PendingIntent open(Context c, String path, int code) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("anvil://" + path), c, MainActivity.class);
        i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void refreshAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        update(c, m, m.getAppWidgetIds(new ComponentName(c, TodayWidget.class)), 0);
        update(c, m, m.getAppWidgetIds(new ComponentName(c, WeekWidget.class)), 1);
        update(c, m, m.getAppWidgetIds(new ComponentName(c, ProteinWidget.class)), 2);
        update(c, m, m.getAppWidgetIds(new ComponentName(c, WaterWidget.class)), 3);
        update(c, m, m.getAppWidgetIds(new ComponentName(c, CaloriesWidget.class)), 4);
    }

    static void update(Context c, AppWidgetManager m, int[] ids, int kind) {
        if (ids == null || ids.length == 0) return;
        SharedPreferences p = prefs(c);
        RemoteViews v;
        if (kind == 0) {
            v = new RemoteViews(c.getPackageName(), R.layout.widget_today);
            v.setTextViewText(R.id.w_label, p.getString("label", "TODAY"));
            v.setTextViewText(R.id.w_streak, p.getString("streak", ""));
            v.setTextViewText(R.id.w_title, p.getString("title", "Open ANVIL"));
            v.setTextViewText(R.id.w_sub, p.getString("sub", "Your training, one tap away"));
            v.setTextViewText(R.id.w_start, p.getString("action", "Open"));
            v.setOnClickPendingIntent(R.id.w_root, open(c, "open", 40));
            v.setOnClickPendingIntent(R.id.w_start, open(c, "start", 41));
        } else if (kind == 1) {
            int done = p.getInt("weekDone", 0);
            int target = Math.max(1, p.getInt("weekTarget", 3));
            v = new RemoteViews(c.getPackageName(), R.layout.widget_week);
            v.setImageViewBitmap(R.id.w_ring, ring(Math.min(1f, done / (float) target), HEAT));
            v.setTextViewText(R.id.w_count, done + "/" + target);
            v.setOnClickPendingIntent(R.id.w_root, open(c, "open", 42));
        } else if (kind == 3) {
            int ml = waterToday(c);
            int t = p.getInt("waterTarget", 0);
            v = new RemoteViews(c.getPackageName(), R.layout.widget_water);
            v.setTextViewText(R.id.w_water, litres(ml));
            v.setTextViewText(R.id.w_water_of, t > 0 ? " / " + litres(t) + " L" : " L");
            v.setProgressBar(R.id.w_bar, 100, t > 0 ? Math.min(100, Math.round(ml * 100f / t)) : 0, false);
            v.setOnClickPendingIntent(R.id.w_root, open(c, "open", 44));
            v.setOnClickPendingIntent(R.id.w_add250, addWater(c, 250));
            v.setOnClickPendingIntent(R.id.w_add500, addWater(c, 500));
        } else if (kind == 4) {
            int k = p.getInt("kcal", 0);
            int t = p.getInt("kcalTarget", 0);
            v = new RemoteViews(c.getPackageName(), R.layout.widget_calories);
            v.setImageViewBitmap(R.id.w_ring, ring(t > 0 ? Math.min(1f, k / (float) t) : 0f, FOOD));
            v.setTextViewText(R.id.w_count, t > 0 ? String.valueOf(Math.max(0, t - k)) : String.valueOf(k));
            v.setTextViewText(R.id.w_unit, t > 0 ? (k > t ? "over" : "kcal left") : "kcal");
            v.setOnClickPendingIntent(R.id.w_root, open(c, "open", 45));
        } else {
            int g = p.getInt("protein", 0);
            int t = p.getInt("proteinTarget", 0);
            v = new RemoteViews(c.getPackageName(), R.layout.widget_protein);
            v.setTextViewText(R.id.w_protein, String.valueOf(g));
            v.setTextViewText(R.id.w_protein_of, t > 0 ? " / " + t + " g" : " g");
            v.setProgressBar(R.id.w_bar, 100, t > 0 ? Math.min(100, Math.round(g * 100f / t)) : 0, false);
            v.setOnClickPendingIntent(R.id.w_root, open(c, "open", 43));
        }
        for (int id : ids) m.updateAppWidget(id, v);
    }

    static final String ACTION_WATER = "in.anvilapp.app.WATER_ADD";

    static String today() {
        return new java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(new java.util.Date());
    }

    /** Water today: what the app last reported (if it's still today) plus taps on the widget since. */
    static int waterToday(Context c) {
        SharedPreferences p = prefs(c);
        String d = today();
        int base = d.equals(p.getString("waterDate", "")) ? p.getInt("water", 0) : 0;
        int extra = 0;
        try {
            org.json.JSONArray q = new org.json.JSONArray(p.getString("pendingWater", "[]"));
            for (int i = 0; i < q.length(); i++) {
                org.json.JSONObject o = q.getJSONObject(i);
                if (d.equals(o.optString("date"))) extra += o.optInt("ml");
            }
        } catch (Exception ignored) {}
        return Math.max(0, base + extra);
    }

    static PendingIntent addWater(Context c, int ml) {
        Intent i = new Intent(c, WaterAdd.class).setAction(ACTION_WATER);
        i.putExtra("ml", ml);
        return PendingIntent.getBroadcast(c, 4600 + ml, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** A + button on the Water widget: note it (the app adds it to your log when it next opens). */
    public static class WaterAdd extends android.content.BroadcastReceiver {
        @Override
        public void onReceive(Context c, Intent intent) {
            int ml = intent.getIntExtra("ml", 0);
            if (ml <= 0 || ml > 2000) return;
            SharedPreferences p = prefs(c);
            try {
                org.json.JSONArray q = new org.json.JSONArray(p.getString("pendingWater", "[]"));
                if (q.length() >= 100) return;
                org.json.JSONObject o = new org.json.JSONObject();
                o.put("date", today());
                o.put("ml", ml);
                o.put("at", System.currentTimeMillis());
                q.put(o);
                p.edit().putString("pendingWater", q.toString()).apply();
            } catch (Exception ignored) {}
            refreshAll(c);
        }
    }

    static String litres(int ml) {
        float l = ml / 1000f;
        return (Math.round(l * 10) % 10 == 0) ? String.valueOf(Math.round(l)) : String.format(java.util.Locale.US, "%.1f", l);
    }

    /** A progress ring as a bitmap (widgets can't draw arcs themselves). */
    static Bitmap ring(float frac, int color) {
        int s = 240;
        Bitmap b = Bitmap.createBitmap(s, s, Bitmap.Config.ARGB_8888);
        Canvas cv = new Canvas(b);
        Paint pt = new Paint(Paint.ANTI_ALIAS_FLAG);
        pt.setStyle(Paint.Style.STROKE);
        pt.setStrokeWidth(26f);
        pt.setStrokeCap(Paint.Cap.ROUND);
        RectF r = new RectF(20, 20, s - 20, s - 20);
        pt.setColor(TRACK);
        cv.drawArc(r, 0, 360, false, pt);
        if (frac > 0) {
            pt.setColor(color);
            cv.drawArc(r, -90, Math.max(4f, 360f * frac), false, pt);
        }
        return b;
    }

    public static class TodayWidget extends AppWidgetProvider {
        @Override
        public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
            update(c, m, ids, 0);
        }
    }

    public static class WeekWidget extends AppWidgetProvider {
        @Override
        public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
            update(c, m, ids, 1);
        }
    }

    public static class WaterWidget extends AppWidgetProvider {
        @Override
        public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
            update(c, m, ids, 3);
        }
    }

    public static class CaloriesWidget extends AppWidgetProvider {
        @Override
        public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
            update(c, m, ids, 4);
        }
    }

    public static class ProteinWidget extends AppWidgetProvider {
        @Override
        public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
            update(c, m, ids, 2);
        }
    }
}
