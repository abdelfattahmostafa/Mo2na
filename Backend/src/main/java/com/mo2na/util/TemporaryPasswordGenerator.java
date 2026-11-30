package com.mo2na.util;

import java.security.SecureRandom;

/**
 * Generates a cryptographically secure temporary password for newly created accounts.
 *
 * <p>The password is composed of {@value #PASSWORD_LENGTH} characters drawn from a
 * safe alphanumeric alphabet ({@code A-Z}, {@code a-z}, {@code 0-9}).
 * Ambiguous characters (e.g. {@code 0}, {@code O}, {@code l}, {@code 1}) are not excluded,
 * so the full alphanumeric alphabet remains available; the UI / notification layer
 * can use a monospace font to disambiguate.
 *
 * <p>The returned plain-text value must be shown to the creator <em>once</em> and then
 * discarded; only its BCrypt hash must be stored.
 */
public final class TemporaryPasswordGenerator {

    private static final int    PASSWORD_LENGTH = 12;
    private static final String ALPHABET        =
            "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private TemporaryPasswordGenerator() {
    }

    /**
     * Generates a new random temporary password.
     *
     * @return a {@value #PASSWORD_LENGTH}-character alphanumeric password
     */
    public static String generate() {
        StringBuilder password = new StringBuilder(PASSWORD_LENGTH);
        for (int i = 0; i < PASSWORD_LENGTH; i++) {
            int index = SECURE_RANDOM.nextInt(ALPHABET.length());
            password.append(ALPHABET.charAt(index));
        }
        return password.toString();
    }
}
