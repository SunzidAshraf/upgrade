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

/** Downloads a newer UpGrade.apk from this project's GitHub releases and installs it over this one. The data stays. */
@CapacitorPlugin(name = "Updater")
public class UpdaterPlugin extends Plugin {

    private static final String RELEASES = "https://github.com/SunzidAshraf/upgrade/releases/", VERSION = "\\d{1,4}\\.\\d{1,2}\\.\\d{1,2}";
    private static WeakReference<UpdaterPlugin> open = new WeakReference<>(null);
    private boolean busy = false;

    @Override
    public void load() {
        open = new WeakReference<>(this);
    }

    private boolean matches(String version) {
        if (!version.matches(VERSION) || !file().isFile()) return false;
        android.content.pm.PackageInfo info = getContext().getPackageManager()
                .getPackageArchiveInfo(file().getAbsolutePath(), 0);
        return info != null && getContext().getPackageName().equals(info.packageName)
                && version.equals(info.versionName);
    }

    @PluginMethod
    public void cached(PluginCall call) {
        String version = call.getString("version", "");
        new Thread(() -> {
            try { call.resolve(new JSObject().put("ready", matches(version))); }
            catch (Exception e) { call.reject("Could not read update", e); }
        }).start();
    }

    private File file() {
        return new File(getContext().getCacheDir(), "update.apk");
    }

    private static String apk(String version) {
        return RELEASES + "download/v" + version + "/UpGrade.apk";
    }

    /**
     * Finds the newest version from where GitHub's "latest release" link leads. GitHub's API would tell more, but it
     * answers only 60 times an hour for everyone on the same internet connection. Gives no version if there is no app file.
     */
    @PluginMethod
    public void latest(PluginCall call) {
        new Thread(() -> {
            try {
                String to = leadsTo(RELEASES + "latest"), start = RELEASES + "tag/v";
                if (to == null) throw new IOException("No release");
                String version = to.startsWith(start) ? to.substring(start.length()) : "";
                boolean found = version.matches(VERSION) && leadsTo(apk(version)) != null;
                call.resolve(new JSObject().put("version", found ? version : ""));
            } catch (Exception e) {
                call.reject("Could not check", e);
            }
        }).start();
    }

    /** The address a link sends you on to, or null if there is nothing there. */
    private static String leadsTo(String link) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(link).openConnection();
        c.setInstanceFollowRedirects(false);
        c.setRequestMethod("HEAD");
        c.setConnectTimeout(15000);
        c.setReadTimeout(15000);
        try {
            int code = c.getResponseCode();
            if (code == 404) return null;
            String to = c.getHeaderField("Location");
            if (code != 302 || to == null) throw new IOException("Answer " + code);
            return to;
        } finally {
            c.disconnect();
        }
    }

    @PluginMethod
    public void download(PluginCall call) {
        String version = call.getString("version", "");
        if (!version.matches(VERSION)) {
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
                fetch(apk(version));
                if (!matches(version)) throw new IOException("Unexpected app or version");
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

    private void fetch(String url) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(20000);
        try {
            if (c.getResponseCode() != 200) throw new IOException("Answer " + c.getResponseCode());
            long size = c.getContentLengthLong(), done = 0;
            int shown = -1;
            try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(file())) {
                byte[] part = new byte[65536];
                for (int n; (n = in.read(part)) > 0; ) {
                    out.write(part, 0, n);
                    done += n;
                    int percent = size > 0 ? (int) ((done * 100) / size) : 0;
                    if (percent != shown) {
                        shown = percent;
                        notifyListeners("progress", new JSObject().put("percent", percent));
                    }
                }
            }
            if (size > 0 && done != size) throw new IOException("The file is not complete");
        } finally {
            c.disconnect();
        }
    }

    /** Android itself refuses the file if it is damaged, older, or not signed with the same key as this app. */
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
