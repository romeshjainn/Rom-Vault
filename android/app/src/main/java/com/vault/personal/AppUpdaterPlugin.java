package com.vault.personal;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import androidx.lifecycle.Lifecycle;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.HashSet;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONException;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private static final long MAX_APK_BYTES = 150L * 1024 * 1024;

    private final AtomicBoolean installing = new AtomicBoolean(false);

    @Override
    public void load() {
        deleteDownloads();
    }

    @PluginMethod
    public void check(PluginCall call) {
        run(call, () -> {
            try {
                AppReleaseSource.Release release = AppReleaseSource.latest();
                JSObject result = new JSObject();
                if (release != null) {
                    JSObject details = new JSObject();
                    details.put("versionCode", release.versionCode);
                    details.put("versionName", release.versionName);
                    details.put("notes", release.notes);
                    details.put("sizeBytes", release.sizeBytes);
                    result.put("release", details);
                }
                call.resolve(result);
            } catch (IOException | JSONException | RuntimeException error) {
                call.reject("The latest version could not be checked", "network");
            }
        });
    }

    @PluginMethod
    public void install(PluginCall call) {
        run(call, () -> {
            if (!installing.compareAndSet(false, true)) {
                call.reject("An update is already downloading", "busy");
                return;
            }
            try {
                prepare(call);
            } catch (GeneralSecurityException error) {
                deleteDownloads();
                call.reject("The update could not be verified", "untrusted");
            } catch (IOException | JSONException | RuntimeException error) {
                deleteDownloads();
                call.reject("The update could not be downloaded", "network");
            } finally {
                installing.set(false);
            }
        });
    }

    private void prepare(PluginCall call) throws IOException, JSONException, GeneralSecurityException {
        String packageName = getContext().getPackageName();
        if (!getContext().getPackageManager().canRequestPackageInstalls()) {
            Intent settings = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.fromParts("package", packageName, null));
            getBridge().executeOnMainThread(() -> {
                try {
                    getActivity().startActivity(settings);
                } catch (ActivityNotFoundException | SecurityException ignored) {}
                call.reject("Allow Vault to install updates, then try again", "permission");
            });
            return;
        }
        AppReleaseSource.Release release = AppReleaseSource.latest();
        if (release == null || release.versionCode != call.getInt("versionCode", 0)) {
            call.reject("That version is no longer the latest", "changed");
            return;
        }

        deleteDownloads();
        File directory = downloads();
        if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("The download folder is unavailable");
        File apk = new File(directory, "vault-" + release.versionCode + ".apk");
        String checksum = download(release, apk);
        if (!checksum.equalsIgnoreCase(release.sha256)) throw new GeneralSecurityException("The checksum does not match");
        verifyPackage(apk, release.versionCode);

        Uri uri = FileProvider.getUriForFile(getContext(), packageName + ".fileprovider", apk);
        Intent installer = new Intent(Intent.ACTION_VIEW);
        installer.setDataAndType(uri, "application/vnd.android.package-archive");
        installer.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        getBridge().executeOnMainThread(() -> {
            if (!getActivity().getLifecycle().getCurrentState().isAtLeast(Lifecycle.State.RESUMED)) {
                deleteDownloads();
                call.reject("Vault was in the background", "background");
                return;
            }
            try {
                getActivity().startActivity(installer);
                call.resolve();
            } catch (ActivityNotFoundException | SecurityException error) {
                deleteDownloads();
                call.reject("The Android installer could not be opened", "unavailable");
            }
        });
    }

    private String download(AppReleaseSource.Release release, File target) throws IOException, GeneralSecurityException {
        HttpURLConnection connection = AppReleaseSource.open(release.apkUrl);
        if (connection == null) throw new IOException("The update file is missing");
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        long received = 0;
        int reported = -1;
        try (InputStream input = connection.getInputStream(); FileOutputStream output = new FileOutputStream(target)) {
            byte[] buffer = new byte[65536];
            int count;
            while ((count = input.read(buffer)) != -1) {
                received += count;
                if (received > MAX_APK_BYTES) throw new IOException("The update file is too large");
                digest.update(buffer, 0, count);
                output.write(buffer, 0, count);
                int percent = release.sizeBytes > 0 ? (int) Math.min(100, (received * 100) / release.sizeBytes) : 0;
                if (percent != reported) {
                    reported = percent;
                    JSObject progress = new JSObject();
                    progress.put("fraction", percent / 100.0);
                    notifyListeners("progress", progress);
                }
            }
            output.getFD().sync();
        } finally {
            connection.disconnect();
        }
        return AppUpdateRules.hex(digest.digest());
    }

    private void verifyPackage(File apk, int versionCode) throws GeneralSecurityException {
        PackageManager manager = getContext().getPackageManager();
        String packageName = getContext().getPackageName();
        int flags = PackageManager.GET_SIGNATURES;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) flags |= PackageManager.GET_SIGNING_CERTIFICATES;
        PackageInfo candidate = manager.getPackageArchiveInfo(apk.getPath(), flags);
        PackageInfo installed;
        try {
            installed = manager.getPackageInfo(packageName, flags);
        } catch (PackageManager.NameNotFoundException error) {
            throw new GeneralSecurityException("The installed app could not be read");
        }
        if (candidate == null || !packageName.equals(candidate.packageName)) throw new GeneralSecurityException("This is a different app");
        if (candidate.versionCode != versionCode || !AppUpdateRules.isNewer(candidate.versionCode, BuildConfig.VERSION_CODE)) {
            throw new GeneralSecurityException("The version does not match");
        }
        Set<String> expected = signers(installed);
        if (expected.isEmpty() || !expected.equals(signers(candidate))) throw new GeneralSecurityException("The signing certificate does not match");
    }

    private static Set<String> signers(PackageInfo info) {
        Signature[] found = null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && info.signingInfo != null) found = info.signingInfo.getApkContentsSigners();
        if (found == null || found.length == 0) found = info.signatures;
        Set<String> signers = new HashSet<>();
        if (found != null) for (Signature signature : found) signers.add(signature.toCharsString());
        return signers;
    }

    private File downloads() {
        return new File(getContext().getCacheDir(), "updates");
    }

    private void deleteDownloads() {
        File[] files = downloads().listFiles();
        if (files != null) for (File file : files) file.delete();
    }

    private void run(PluginCall call, Runnable task) {
        getBridge().executeOnMainThread(() -> {
            if (!SmsReaderPlugin.isVaultPage(getBridge())) {
                call.reject("Not available on this page", "forbidden");
                return;
            }
            new Thread(task, "vault-updater").start();
        });
    }
}
