package com.vault.personal;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.net.URL;
import org.junit.Test;

public class AppUpdateRulesTest {

    @Test
    public void allowsOnlyGitHubOverHttps() throws Exception {
        assertTrue(AppUpdateRules.isAllowed(new URL("https://api.github.com/repos/a/b")));
        assertTrue(AppUpdateRules.isAllowed(new URL("https://release-assets.githubusercontent.com/x?sig=1")));
        assertFalse(AppUpdateRules.isAllowed(new URL("http://github.com/x")));
        assertFalse(AppUpdateRules.isAllowed(new URL("https://github.com.evil.test/x")));
        assertFalse(AppUpdateRules.isAllowed(new URL("https://github.com@evil.test/x")));
        assertFalse(AppUpdateRules.isAllowed(new URL("https://github.com:8443/x")));
    }

    @Test
    public void acceptsOnlyAssetsOfThisRepository() {
        assertTrue(AppUpdateRules.isAsset(AppUpdateRules.ASSET_PREFIX + "v1.0.5/rom-vault.apk"));
        assertFalse(AppUpdateRules.isAsset("https://github.com/someone/else/releases/download/v1/rom-vault.apk"));
        assertFalse(AppUpdateRules.isAsset(AppUpdateRules.ASSET_PREFIX + "../../../../else/rom-vault.apk"));
    }

    @Test
    public void refusesTheSameOrAnOlderVersion() {
        assertTrue(AppUpdateRules.isNewer(5, 4));
        assertFalse(AppUpdateRules.isNewer(4, 4));
        assertFalse(AppUpdateRules.isNewer(3, 4));
    }

    @Test
    public void readsChecksums() {
        assertEquals("00ff10", AppUpdateRules.hex(new byte[] { 0, (byte) 0xff, 0x10 }));
        assertTrue(AppUpdateRules.isSha256("a".repeat(64)));
        assertFalse(AppUpdateRules.isSha256("a".repeat(63)));
        assertFalse(AppUpdateRules.isSha256("g".repeat(64)));
    }
}
