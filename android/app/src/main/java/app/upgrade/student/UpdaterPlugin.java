package app.upgrade.student;

import android.app.PendingIntent;
import android.content.Intent;
import android.content.pm.PackageInstaller;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.lang.ref.WeakReference;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/** Downloads a newer UpGrade.apk from this project's GitHub releases and installs it over this one. The data stays. */
@CapacitorPlugin(name = "Updater")
public class UpdaterPlugin extends Plugin {

    private static final String FROM = "https://github.com/SunzidAshraf/upgrade/releases/download/";
    private static WeakReference<UpdaterPlugin> open = new WeakReference<>(null);
    private boolean busy = false;

    @Override
    public void load() {
        open = new WeakReference<>(this);
        file().delete();
    }

    private File file() {
        return new File(getContext().getCacheDir(), "update.apk");
    }

    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url", ""), sha256 = call.getString("sha256", "");
        if (!url.startsWith(FROM) || !sha256.matches("[0-9a-f]{64}")) {
            call.reject("Not an UpGrade release");
            return;
        }
        synchronized (this) {
            if (busy) {
                call.reject("Already downloading");
                return;
            }
            busy = true;
        }
        new Thread(() -> {
            try {
                fetch(url, sha256);
                call.resolve();
            } catch (Exception e) {
                file().delete();
                call.reject("The download did not finish", e);
            } finally {
                synchronized (this) {
                    busy = false;
                }
            }
        }).start();
    }

    private void fetch(String url, String sha256) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(20000);
        try {
            if (c.getResponseCode() != 200) throw new IOException("Answer " + c.getResponseCode());
            long size = c.getContentLengthLong(), done = 0;
            int shown = -1;
            MessageDigest hash = MessageDigest.getInstance("SHA-256");
            try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(file())) {
                byte[] part = new byte[65536];
                for (int n; (n = in.read(part)) > 0; ) {
                    out.write(part, 0, n);
                    hash.update(part, 0, n);
                    done += n;
                    int percent = size > 0 ? (int) ((done * 100) / size) : 0;
                    if (percent != shown) {
                        shown = percent;
                        notifyListeners("progress", new JSObject().put("percent", percent));
                    }
                }
            }
            StringBuilder hex = new StringBuilder();
            for (byte b : hash.digest()) hex.append(String.format("%02x", b));
            if (!hex.toString().equals(sha256)) throw new IOException("The file is damaged");
        } finally {
            c.disconnect();
        }
    }

    /** Android itself refuses the file if it was not signed with the same key as this app. */
    @PluginMethod
    public void install(PluginCall call) {
        PackageInstaller installer = getContext().getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        p.setAppPackageName(getContext().getPackageName());
        p.setSize(file().length());
        // From Android 12 an app may update itself without asking again, once it is allowed to install.
        if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        int id = -1;
        try {
            for (PackageInstaller.SessionInfo old : installer.getMySessions()) installer.abandonSession(old.getSessionId());
            id = installer.createSession(p);
            try (PackageInstaller.Session s = installer.openSession(id)) {
                try (InputStream in = new FileInputStream(file()); OutputStream out = s.openWrite("UpGrade.apk", 0, file().length())) {
                    byte[] part = new byte[65536];
                    for (int n; (n = in.read(part)) > 0; ) out.write(part, 0, n);
                    s.fsync(out);
                }
                Intent answer = new Intent(getContext(), UpdateReceiver.class).setAction(UpdateReceiver.ANSWER);
                int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
                s.commit(PendingIntent.getBroadcast(getContext(), id, answer, flags).getIntentSender());
            }
            call.resolve();
        } catch (Exception e) {
            if (id >= 0) try { installer.abandonSession(id); } catch (Exception ignored) { /* already gone */ }
            call.reject("The update could not be installed", e);
        }
    }

    /** Android asks the person first, or says why it stopped. When it works, this app is closed and replaced. */
    static void answer(int status, Intent ask) {
        UpdaterPlugin p = open.get();
        if (p == null || p.getActivity() == null) return;
        if (status == PackageInstaller.STATUS_PENDING_USER_ACTION && ask != null) p.getActivity().startActivity(ask);
        else if (status != PackageInstaller.STATUS_SUCCESS) p.notifyListeners("stopped", new JSObject().put("cancelled", status == PackageInstaller.STATUS_FAILURE_ABORTED));
    }
}
