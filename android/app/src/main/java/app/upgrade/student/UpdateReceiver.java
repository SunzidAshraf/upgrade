package app.upgrade.student;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;

/** Hears how an update went, and offers to open UpGrade again after it was replaced. */
public class UpdateReceiver extends BroadcastReceiver {

    static final String ANSWER = "app.upgrade.student.UPDATE_ANSWER";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (ANSWER.equals(intent.getAction())) {
            Intent ask = intent.getParcelableExtra(Intent.EXTRA_INTENT);
            UpdaterPlugin.answer(intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE), ask);
        } else if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) {
            NotificationManager m = context.getSystemService(NotificationManager.class);
            if (!m.areNotificationsEnabled()) return;
            m.createNotificationChannel(new NotificationChannel("updates", "Updates", NotificationManager.IMPORTANCE_DEFAULT));
            Intent start = new Intent(context, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            m.notify(
                -1,
                new Notification.Builder(context, "updates")
                    .setSmallIcon(R.drawable.ic_stat_upgrade)
                    .setContentTitle("UpGrade is up to date")
                    .setContentText("Tap to open it again.")
                    .setAutoCancel(true)
                    .setContentIntent(PendingIntent.getActivity(context, 0, start, PendingIntent.FLAG_IMMUTABLE))
                    .build()
            );
        }
    }
}
