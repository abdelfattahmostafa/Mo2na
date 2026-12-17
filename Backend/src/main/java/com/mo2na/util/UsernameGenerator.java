package com.mo2na.util;

import java.text.Normalizer;
import java.util.Arrays;
import java.util.Locale;

/**
 * Generates compact, lowercase, initials-based usernames (for example,
 * {@code "zeyad khaled salama"} → prefix {@code "zk"} → {@code "zk001"}).
 */
public final class UsernameGenerator {

    private static final String DEFAULT_PREFIX = "us";

    private UsernameGenerator() {
    }

    /**
     * Derives the lowercase 2-character initials prefix from a full name.
     *
     * <ul>
     *   <li>Two or more words: first letter of the first word + first letter of the second word
     *       (for example, {@code "zeyad khaled salama"} → {@code "zk"}).</li>
     *   <li>Single word: first two alphanumeric characters (for example, {@code "Zeyad"} → {@code "ze"}).</li>
     *   <li>Names without Latin letters/digits: first two alphanumeric characters of the fallback
     *       employee ID (for example, {@code "MGR-00002"} → {@code "mg"}), or {@code "us"}.</li>
     * </ul>
     */
    public static String toBaseUsername(String fullName, String fallback) {
        String normalized = fullName == null
                ? ""
                : Normalizer.normalize(fullName, Normalizer.Form.NFD)
                        .replaceAll("\\p{M}", "")
                        .toLowerCase(Locale.ROOT);

        String[] tokens = Arrays.stream(normalized.split("[^a-z0-9]+"))
                .filter(token -> !token.isEmpty())
                .toArray(String[]::new);

        if (tokens.length >= 2) {
            return "" + tokens[0].charAt(0) + tokens[1].charAt(0);
        }
        if (tokens.length == 1) {
            return tokens[0].length() >= 2 ? tokens[0].substring(0, 2) : tokens[0];
        }

        String fallbackClean = fallback == null
                ? ""
                : fallback.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "");
        if (fallbackClean.length() >= 2) {
            return fallbackClean.substring(0, 2);
        }
        return fallbackClean.isEmpty() ? DEFAULT_PREFIX : fallbackClean;
    }

    /**
     * Formats an initials prefix and 1-based sequential number into a username.
     * Example: {@code formatUsername("zk", 1)} → {@code "zk001"}.
     */
    public static String formatUsername(String prefix, int sequence) {
        return prefix + String.format(Locale.ROOT, "%03d", sequence);
    }
}
