package com.vault.personal;

import java.net.URL;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

final class AppUpdateRules {

    static final String ASSET_PREFIX = "https://github.com/romeshjainn/Rom-Vault/releases/download/";

    private static final Set<String> HOSTS = new HashSet<>(
        Arrays.asList("api.github.com", "github.com", "objects.githubusercontent.com", "release-assets.githubusercontent.com")
    );

    private AppUpdateRules() {}

    static boolean isAllowed(URL url) {
        if (!"https".equalsIgnoreCase(url.getProtocol()) || url.getUserInfo() != null) return false;
        if (url.getPort() != -1 && url.getPort() != 443) return false;
        return HOSTS.contains(url.getHost().toLowerCase(Locale.ROOT));
    }

    static boolean isAsset(String address) {
        return address.startsWith(ASSET_PREFIX) && !address.contains("..");
    }

    static boolean isNewer(int versionCode, int installed) {
        return versionCode > installed;
    }

    static boolean isSha256(String value) {
        return value.matches("[0-9a-fA-F]{64}");
    }

    static String hex(byte[] bytes) {
        StringBuilder text = new StringBuilder();
        for (byte value : bytes) text.append(String.format(Locale.ROOT, "%02x", value & 0xff));
        return text.toString();
    }
}
