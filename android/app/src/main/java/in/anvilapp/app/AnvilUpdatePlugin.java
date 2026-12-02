package in.anvilapp.app;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Updates the app in place: downloads the new APK from GitHub Releases into the app's cache and
 * opens Android's installer, which shows "Update" (same signing key, so data is kept).
 */
@CapacitorPlugin(name = "AnvilUpdate")
public class AnvilUpdatePlugin extends Plugin {

    @PluginMethod
    public void install(PluginCall call) {
        final String url = call.getString("url", "");
        final String version = call.getString("version", "new").replaceAll("[^0-9A-Za-z.]", "");
        if (url == null || !url.startsWith("https://github.com/")) {
            call.reject("Updates only come from GitHub", "bad-url");
            return;
        }
        final Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= 26 && !ctx.getPackageManager().canRequestPackageInstalls()) {
            Intent s = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + ctx.getPackageName()));
            s.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(s);
            call.reject("Allow installs from ANVIL first", "permission");
            return;
        }
        new Thread(() -> {
            HttpURLConnection c = null;
            try {
                File dir = new File(ctx.getCacheDir(), "update");
                if (!dir.exists() && !dir.mkdirs()) throw new Exception("No space for the update");
                // each version has its own file; a finished download is reused, never overwritten
                // while Android's installer may still be reading it
                File apk = new File(dir, "ANVIL-" + version + ".apk");
                File[] old = dir.listFiles();
                if (old != null) for (File f : old) if (!f.getName().equals(apk.getName()) && !f.getName().equals(apk.getName() + ".part")) f.delete();
                if (!apk.exists() || !isOurUpdate(ctx, apk)) {
                    File part = new File(dir, apk.getName() + ".part");
                    if (part.exists()) part.delete();
                    String next = url;
                    for (int hop = 0; hop < 5; hop++) {
                        c = (HttpURLConnection) new URL(next).openConnection();
                        c.setInstanceFollowRedirects(false);
                        c.setConnectTimeout(20000);
                        c.setReadTimeout(30000);
                        int code = c.getResponseCode();
                        if (code >= 300 && code < 400) {
                            String loc = c.getHeaderField("Location");
                            c.disconnect();
                            if (loc == null || !loc.startsWith("https://")) throw new Exception("Bad redirect");
                            next = loc;
                            continue;
                        }
                        if (code != 200) throw new Exception("Download failed (" + code + ")");
                        break;
                    }
                    long total = c.getContentLengthLong();
                    long got = 0;
                    try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(part)) {
                        byte[] buf = new byte[65536];
                        int n, last = -1;
                        while ((n = in.read(buf)) > 0) {
                            out.write(buf, 0, n);
                            got += n;
                            if (total > 0) {
                                int p = (int) (got * 100 / total);
                                if (p != last) {
                                    last = p;
                                    JSObject ev = new JSObject();
                                    ev.put("percent", p);
                                    notifyListeners("progress", ev);
                                }
                            }
                        }
                        out.getFD().sync();
                    }
                    if (total > 0 && got != total) throw new Exception("The download was cut off. Try again.");
                    if (apk.exists()) apk.delete();
                    if (!part.renameTo(apk)) throw new Exception("Couldn't save the update");
                    if (!isOurUpdate(ctx, apk)) {
                        apk.delete();
                        call.reject("This file isn't a newer ANVIL signed with the app's key, so it wasn't installed.", "signature");
                        return;
                    }
                }
                Uri uri = FileProvider.getUriForFile(ctx, ctx.getPackageName() + ".fileprovider", apk);
                Intent i = new Intent(Intent.ACTION_VIEW);
                i.setDataAndType(uri, "application/vnd.android.package-archive");
                i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(i);
                call.resolve();
            } catch (Exception e) {
                call.reject(e.getMessage() == null ? "Update failed" : e.getMessage(), "failed");
            } finally {
                if (c != null) c.disconnect();
            }
        }).start();
    }

    /**
     * The file is a readable ANVIL APK, newer than this install, and (where the phone reports it)
     * signed with the same key. Only a definite mismatch returns false; Android re-checks anyway.
     */
    @SuppressWarnings("deprecation")
    static boolean isOurUpdate(Context ctx, File apk) {
        try {
            PackageManager pm = ctx.getPackageManager();
            int flags = Build.VERSION.SDK_INT >= 28 ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
            PackageInfo file = pm.getPackageArchiveInfo(apk.getAbsolutePath(), flags);
            PackageInfo mine = pm.getPackageInfo(ctx.getPackageName(), flags);
            if (file == null) return false; // not a readable APK (for example, a cut-off download)
            if (mine == null || !ctx.getPackageName().equals(file.packageName)) return false;
            long fv = Build.VERSION.SDK_INT >= 28 ? file.getLongVersionCode() : file.versionCode;
            long mv = Build.VERSION.SDK_INT >= 28 ? mine.getLongVersionCode() : mine.versionCode;
            if (fv <= mv) return false;
            Signature[] a = Build.VERSION.SDK_INT >= 28 ? (file.signingInfo == null ? null : file.signingInfo.getApkContentsSigners()) : file.signatures;
            Signature[] b = Build.VERSION.SDK_INT >= 28 ? (mine.signingInfo == null ? null : mine.signingInfo.getApkContentsSigners()) : mine.signatures;
            // a phone that can't report signers: let Android's own check decide (it always verifies)
            if (a == null || b == null || a.length == 0 || b.length == 0) return true;
            if (a.length != b.length) return false;
            for (int k = 0; k < a.length; k++) if (!a[k].equals(b[k])) return false;
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}
