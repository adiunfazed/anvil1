package in.anvilapp.app;

import android.app.AlarmManager;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;

/** The app's side of training alarms: schedule them, pick a song, and preview a sound. */
@CapacitorPlugin(name = "AnvilAlarm")
public class AnvilAlarmPlugin extends Plugin {

    private MediaPlayer preview;

    /** alarms: [{id, at, title, body}] replaces all; sound: "tone:rise|pulse|forge" or a content:// song. */
    @PluginMethod
    public void setAlarms(PluginCall call) {
        try {
            JSArray list = call.getArray("alarms", new JSArray());
            String sound = call.getString("sound", "tone:rise");
            Alarms.prefs(getContext()).edit().putString("sound", sound).apply();
            Alarms.replace(getContext(), new JSONArray(list.toString()));
            call.resolve();
        } catch (Exception e) {
            call.reject("Couldn't set the alarms", "failed");
        }
    }

    /** Can this phone ring alarms exactly on time? */
    @PluginMethod
    public void status(PluginCall call) {
        AlarmManager am = (AlarmManager) getContext().getSystemService(Context.ALARM_SERVICE);
        JSObject r = new JSObject();
        r.put("exact", am != null && (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()));
        call.resolve(r);
    }

    /** Let the person choose a song from their phone; keeps permission to play it later. */
    @PluginMethod
    public void pickSound(PluginCall call) {
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        i.addCategory(Intent.CATEGORY_OPENABLE);
        i.setType("audio/*");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, i, "picked");
    }

    @ActivityCallback
    private void picked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        if (result.getResultCode() != android.app.Activity.RESULT_OK || data == null || data.getData() == null) {
            JSObject r = new JSObject();
            r.put("cancelled", true);
            call.resolve(r);
            return;
        }
        Uri uri = data.getData();
        ContentResolver cr = getContext().getContentResolver();
        try {
            cr.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
        } catch (Exception ignored) {}
        String name = "Song from your phone";
        try (Cursor c = cr.query(uri, new String[] {OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                String n = c.getString(0);
                if (n != null && !n.isEmpty()) name = n.replaceAll("\\.[A-Za-z0-9]{2,4}$", "");
            }
        } catch (Exception ignored) {}
        JSObject r = new JSObject();
        r.put("uri", uri.toString());
        r.put("name", name);
        call.resolve(r);
    }

    /** Play a sound for a few seconds on the alarm volume. */
    @PluginMethod
    public void preview(PluginCall call) {
        stopPreviewNow();
        String sound = call.getString("sound", "tone:rise");
        try {
            preview = new MediaPlayer();
            preview.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            Uri u = sound.startsWith("content://") ? Uri.parse(sound) : Uri.parse("android.resource://" + getContext().getPackageName() + "/" + AlarmService.toneRes(sound));
            preview.setDataSource(getContext(), u);
            preview.prepare();
            preview.start();
            final MediaPlayer p = preview;
            new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(() -> {
                if (preview == p) stopPreviewNow();
            }, 5000);
            call.resolve();
        } catch (Exception e) {
            stopPreviewNow();
            call.reject("Couldn't play that sound", "play");
        }
    }

    @PluginMethod
    public void stopPreview(PluginCall call) {
        stopPreviewNow();
        call.resolve();
    }

    private void stopPreviewNow() {
        if (preview != null) {
            try {
                preview.stop();
            } catch (Exception ignored) {}
            preview.release();
            preview = null;
        }
    }

    @Override
    protected void handleOnDestroy() {
        stopPreviewNow();
    }
}
