package in.anvilapp.app;

import android.Manifest;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.BitmapFactory;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PermissionState;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.Base64;

/** Native share-sheet and gallery export for generated ANVIL PNG cards. */
@CapacitorPlugin(name = "AnvilMedia", permissions = {
    @Permission(alias = "storage", strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE })
})
public class AnvilMediaPlugin extends Plugin {

    @PluginMethod
    public void shareImage(PluginCall call) {
        try {
            byte[] bytes = decode(call);
            String name = safeName(call.getString("fileName", "anvil-workout.png"));
            File dir = new File(getContext().getCacheDir(), "shared-cards");
            if (!dir.exists() && !dir.mkdirs()) throw new Exception("Could not create share cache");
            File file = new File(dir, name);
            try (FileOutputStream out = new FileOutputStream(file)) { out.write(bytes); out.flush(); }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            Intent send = new Intent(Intent.ACTION_SEND);
            send.setType("image/png");
            send.putExtra(Intent.EXTRA_STREAM, uri);
            send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(android.content.ClipData.newUri(getContext().getContentResolver(), "ANVIL workout card", uri));
            getActivity().runOnUiThread(() -> {
                try {
                    getActivity().startActivity(Intent.createChooser(send, "Share workout card"));
                    JSObject result = new JSObject();
                    result.put("shared", true);
                    call.resolve(result);
                } catch (Exception e) {
                    call.reject("Could not open the share menu", e);
                }
            });
        } catch (Exception e) {
            call.reject("Could not prepare workout card for sharing", e);
        }
    }

    @PluginMethod
    public void saveImage(PluginCall call) {
        if (Build.VERSION.SDK_INT < 29 && getPermissionState("storage") != PermissionState.GRANTED) {
            requestPermissionForAlias("storage", call, "storagePermissionCallback");
            return;
        }
        writeToGallery(call);
    }

    @PermissionCallback
    private void storagePermissionCallback(PluginCall call) {
        if (getPermissionState("storage") != PermissionState.GRANTED) {
            call.reject("Storage permission is needed to save the card to your gallery");
            return;
        }
        writeToGallery(call);
    }

    private void writeToGallery(PluginCall call) {
        Uri inserted = null;
        try {
            byte[] bytes = decode(call);
            String name = safeName(call.getString("fileName", "anvil-workout.png"));
            if (Build.VERSION.SDK_INT >= 29) {
                ContentValues values = new ContentValues();
                values.put(MediaStore.Images.Media.DISPLAY_NAME, name);
                values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/ANVIL");
                values.put(MediaStore.Images.Media.IS_PENDING, 1);
                inserted = getContext().getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                if (inserted == null) throw new Exception("Gallery could not create an image entry");
                try (OutputStream out = getContext().getContentResolver().openOutputStream(inserted)) {
                    if (out == null) throw new Exception("Could not open gallery image");
                    out.write(bytes);
                    out.flush();
                }
                ContentValues ready = new ContentValues();
                ready.put(MediaStore.Images.Media.IS_PENDING, 0);
                getContext().getContentResolver().update(inserted, ready, null, null);
            } else {
                File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), "ANVIL");
                if (!dir.exists() && !dir.mkdirs()) throw new Exception("Could not create Pictures/ANVIL");
                File file = new File(dir, name);
                try (FileOutputStream out = new FileOutputStream(file)) { out.write(bytes); out.flush(); }
                MediaScannerConnection.scanFile(getContext(), new String[]{file.getAbsolutePath()}, new String[]{"image/png"}, null);
            }
            JSObject result = new JSObject();
            result.put("saved", true);
            result.put("location", "Pictures/ANVIL");
            call.resolve(result);
        } catch (Exception e) {
            if (inserted != null) try { getContext().getContentResolver().delete(inserted, null, null); } catch (Exception ignored) {}
            call.reject("Could not save workout card to the gallery", e);
        }
    }

    private byte[] decode(PluginCall call) throws Exception {
        String encoded = call.getString("base64");
        if (encoded == null || encoded.isEmpty()) throw new Exception("Image data is missing");
        byte[] bytes = Base64.getDecoder().decode(encoded);
        if (bytes.length < 8 || BitmapFactory.decodeByteArray(bytes, 0, bytes.length) == null) throw new Exception("Image data is invalid");
        return bytes;
    }

    private String safeName(String value) {
        String name = value == null ? "anvil-workout.png" : value.replaceAll("[^A-Za-z0-9._-]", "-");
        if (!name.toLowerCase().endsWith(".png")) name += ".png";
        return name.length() > 100 ? name.substring(name.length() - 100) : name;
    }
}
