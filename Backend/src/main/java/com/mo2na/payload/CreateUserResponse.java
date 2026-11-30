package com.mo2na.payload;

import com.mo2na.model.Role;

/**
 * Response returned after a successful staff-creation call ({@code POST /api/users}).
 *
 * <p><strong>Security note:</strong> {@code temporaryPassword} is the only moment the
 * plain-text credential is exposed.  It is generated in-memory, never written to the
 * database, and must be communicated to the new employee through a secure channel.
 * After this response is sent the value is irrecoverable; only its BCrypt hash is stored.
 *
 * @param userId            the auto-generated database primary key
 * @param employeeId        the auto-generated employee identifier (e.g. {@code MGR-00002})
 * @param username          the auto-generated login username slug
 * @param fullName          the display name supplied by the creator
 * @param role              the assigned role
 * @param temporaryPassword the one-time plain-text password the employee uses on first login
 * @param mustChangePassword always {@code true} — the employee must set a personal password
 *                           before accessing any other endpoint
 */
public record CreateUserResponse(
        Long   userId,
        String employeeId,
        String username,
        String fullName,
        Role   role,
        String temporaryPassword,
        boolean mustChangePassword
) {
}
