package com.mo2na.util;

import java.text.Normalizer;
import java.util.Locale;

/** Generates a URL-safe, lowercase username slug from a full name. */
public final class UsernameGenerator {

    private static final int MAX_BASE_LENGTH = 90;

    private UsernameGenerator() {
    }

    /**
     * Derives a normalized username base. Names without Latin letters/digits use the
     * supplied unique employee ID as a meaningful fallback (for example, csh-00005).
     */
    public static String toBaseUsername(String fullName, String fallback) {
        String normalized = Normalizer.normalize(fullName, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT);
        String slug = normalized.replaceAll("[^a-z0-9]+", ".")
                .replaceAll("^\\.+|\\.+$", "");
        if (slug.isEmpty()) {
            slug = fallback.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9-]+", "-")
                    .replaceAll("^-+|-+$", "");
        }
        if (slug.length() > MAX_BASE_LENGTH) {
            slug = slug.substring(0, MAX_BASE_LENGTH).replaceAll("\\.+$", "");
        }
        return slug.isEmpty() ? "user" : slug;
    }
}
