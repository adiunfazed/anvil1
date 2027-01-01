package in.anvilapp.app;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.text.DateFormat;
import java.util.Date;

/** The full-screen alarm, shown over the lock screen: the time, the workout, Stop and Snooze. */
public class AlarmActivity extends Activity {

    private static AlarmActivity open;

    static void closeIfOpen() {
        if (open != null) open.finish();
    }

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        open = this;
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            if (km != null) km.requestDismissKeyguard(this, null);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        Intent in = getIntent();
        String title = in.getStringExtra("title");
        String body = in.getStringExtra("body");
        float d = getResources().getDisplayMetrics().density;

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER_HORIZONTAL);
        root.setBackgroundColor(Color.BLACK);
        root.setPadding((int) (28 * d), (int) (120 * d), (int) (28 * d), (int) (56 * d));

        TextView time = new TextView(this);
        time.setText(DateFormat.getTimeInstance(DateFormat.SHORT).format(new Date()));
        time.setTextColor(Color.WHITE);
        time.setTextSize(64);
        time.setTypeface(Typeface.DEFAULT_BOLD);
        time.setGravity(Gravity.CENTER);
        root.addView(time);

        TextView t = new TextView(this);
        t.setText(title == null ? "Time to train" : title);
        t.setTextColor(0xFFFF6324);
        t.setTextSize(24);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, (int) (18 * d), 0, 0);
        root.addView(t);

        TextView s = new TextView(this);
        s.setText(body == null ? "" : body);
        s.setTextColor(0xFFA1A1A6);
        s.setTextSize(16);
        s.setGravity(Gravity.CENTER);
        s.setPadding(0, (int) (6 * d), 0, 0);
        root.addView(s);

        LinearLayout spacer = new LinearLayout(this);
        root.addView(spacer, new LinearLayout.LayoutParams(1, 0, 1f));

        root.addView(button("Snooze 10 min", 0xFF2C2C2E, d, v -> act(AlarmService.ACTION_SNOOZE)));
        TextView stop = button("Stop", 0xFFFF6324, d, v -> act(AlarmService.ACTION_STOP));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, (int) (60 * d));
        lp.topMargin = (int) (12 * d);
        root.addView(stop, lp);
        setContentView(root);
    }

    private TextView button(String label, int color, float d, android.view.View.OnClickListener on) {
        TextView b = new TextView(this);
        b.setText(label);
        b.setTextColor(Color.WHITE);
        b.setTextSize(18);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setGravity(Gravity.CENTER);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(color);
        bg.setCornerRadius(20 * d);
        b.setBackground(bg);
        b.setMinHeight((int) (60 * d));
        b.setOnClickListener(on);
        b.setClickable(true);
        return b;
    }

    private void act(String action) {
        Intent i = new Intent(this, AlarmService.class).setAction(action);
        startService(i);
        finish();
    }

    @Override
    protected void onDestroy() {
        if (open == this) open = null;
        super.onDestroy();
    }
}
