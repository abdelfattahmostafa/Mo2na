package com.mo2na.payload;

/**
 * Response returned after a successful password reset ({@code POST /api/users/{userId}/reset-password}).
 *
 * <p>Matches the API Contract v1.1 §7.6 response schema.
 *
 * <p><strong>Security note:</strong> {@code temporaryPassword} is exposed exactly once here.
 * It is never stored in plain text; only its BCrypt hash lives in the database.
 * The caller (OWNER or MANAGER) must relay it to the target employee through a secure channel.
 *
 * @param userId            the target user's database primary key
 * @param mustChangePassword always {@code true} — the employee must change this password on next login
 * @param temporaryPassword the one-time plain-text password the employee uses on next login
 */
public record ResetPasswordResponse(
        Long    userId,
        boolean mustChangePassword,
        String  temporaryPassword
) {
}
