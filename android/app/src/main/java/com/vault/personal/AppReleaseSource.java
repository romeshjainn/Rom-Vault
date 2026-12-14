package com.vault.personal;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

final class AppReleaseSource {

    static final class Release {

        int versionCode;
        String versionName;
        String sha256;
        String notes;
        String apkUrl;
        long sizeBytes;
    }

    private static final String LATEST = "https://api.github.com/repos/romeshjainn/Rom-Vault/releases/latest";
    private static final String APK_ASSET = "rom-vault.apk";
    private static final String INFO_ASSET = "rom-vault.json";
    private static final int MAX_REDIRECTS = 5;
    private static final int MAX_JSON_BYTES = 1024 * 1024;
    private static final int MAX_NOTES = 4000;

    private AppReleaseSource() {}

    static Release latest() throws IOException, JSONException {
        JSONObject latest = readJson(LATEST);
        if (latest == null || latest.optBoolean("draft") || latest.optBoolean("prerelease")) return null;
        JSONObject apk = asset(latest, APK_ASSET);
        JSONObject info = asset(latest, INFO_ASSET);
        if (apk == null || info == null) return null;
        JSONObject details = readJson(info.getString("browser_download_url"));
        if (details == null) return null;

        Release release = new Release();
        release.versionCode = details.getInt("versionCode");
        release.versionName = details.getString("versionName");
        release.sha256 = details.getString("sha256");
        release.apkUrl = apk.getString("browser_download_url");
        release.sizeBytes = apk.optLong("size");
        release.notes = latest.isNull("body") ? "" : latest.optString("body").trim();
        if (release.notes.length() > MAX_NOTES) release.notes = release.notes.substring(0, MAX_NOTES);
        if (!AppUpdateRules.isSha256(release.sha256)) throw new IOException("The release checksum is not valid");
        return AppUpdateRules.isNewer(release.versionCode, BuildConfig.VERSION_CODE) ? release : null;
    }

    static HttpURLConnection open(String address) throws IOException {
        URL url = new URL(address);
        for (int hop = 0; hop <= MAX_REDIRECTS; hop++) {
            if (!AppUpdateRules.isAllowed(url)) throw new IOException("The download address is not allowed");
            HttpURLConnection connection = (HttpURLConnection) url.openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(30000);
            connection.setUseCaches(false);
            connection.setRequestProperty("User-Agent", "android-app-updater");
            int status = connection.getResponseCode();
            if (status == 200) return connection;
            String location = connection.getHeaderField("Location");
            connection.disconnect();
            if (status == 404) return null;
            boolean redirect = status == 301 || status == 302 || status == 303 || status == 307 || status == 308;
            if (!redirect || location == null) throw new IOException("The server answered " + status);
            url = new URL(url, location);
        }
        throw new IOException("Too many redirects");
    }

    private static JSONObject asset(JSONObject release, String name) {
        JSONArray assets = release.optJSONArray("assets");
        if (assets == null) return null;
        for (int index = 0; index < assets.length(); index++) {
            JSONObject asset = assets.optJSONObject(index);
            if (asset == null || !name.equals(asset.optString("name"))) continue;
            if (AppUpdateRules.isAsset(asset.optString("browser_download_url"))) return asset;
        }
        return null;
    }

    private static JSONObject readJson(String address) throws IOException, JSONException {
        HttpURLConnection connection = open(address);
        if (connection == null) return null;
        try (InputStream input = connection.getInputStream(); ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            byte[] buffer = new byte[8192];
            int count;
            while ((count = input.read(buffer)) != -1) {
                output.write(buffer, 0, count);
                if (output.size() > MAX_JSON_BYTES) throw new IOException("The release details are too large");
            }
            return new JSONObject(new String(output.toByteArray(), StandardCharsets.UTF_8));
        } finally {
            connection.disconnect();
        }
    }
}
