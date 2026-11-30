package com.mo2na.payload;

import com.mo2na.model.AccountStatus;
import com.mo2na.model.Role;
import com.mo2na.model.User;

import java.time.Instant;

/**
 * Full user profile representation returned by read and update endpoints.
 *
 * <p>Extends {@link UserSummaryResponse} with the audit fields
 * ({@code createdAt}, {@code createdBy}, {@code updatedAt}, {@code updatedBy})
 * required by the API Contract §7.2 and §7.4.
 *
 * <p>Sensitive fields ({@code passwordHash}, {@code failedLoginAttempts},
 * {@code lockoutUntil}) are intentionally excluded.
 *
 * @param userId            database primary key
 * @param employeeId        auto-generated role-prefixed identifier (regenerated when role changes)
 * @param username          auto-generated login slug (immutable)
 * @param fullName          display name
 * @param role              assigned role
 * @param accountStatus     current lifecycle status
 * @param mustChangePassword whether the user must change their password on next login
 * @param createdAt         UTC timestamp of account creation
 * @param createdBy         userId of the account creator; {@code null} for the seeded OWNER
 * @param updatedAt         UTC timestamp of the last update; {@code null} if never updated
 * @param updatedBy         userId of the last updater; {@code null} if never updated
 */
public record UserProfileResponse(
        Long          userId,
        String        employeeId,
        String        username,
        String        fullName,
        Role          role,
        AccountStatus accountStatus,
        boolean       mustChangePassword,
        Instant       createdAt,
        Long          createdBy,
        Instant       updatedAt,
        Long          updatedBy
) {
    /**
     * Maps a {@link User} entity to its safe profile representation.
     *
     * @param user the entity to map
     * @return a fully populated {@code UserProfileResponse}
     */
    public static UserProfileResponse from(User user) {
        return new UserProfileResponse(
                user.getUserId(),
                user.getEmployeeId(),
                user.getUsername(),
                user.getFullName(),
                user.getRole(),
                user.getAccountStatus(),
                user.isMustChangePassword(),
                user.getCreatedAt(),
                user.getCreatedBy(),
                user.getUpdatedAt(),
                user.getUpdatedBy()
        );
    }
}
