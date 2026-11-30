package com.mo2na.payload;

import com.mo2na.model.Role;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Request body for the user-update endpoint ({@code PUT /api/users/{userId}}).
 *
 * <p>Only the fields explicitly listed here may be changed by the caller.
 * The following are intentionally absent and cannot be modified through this endpoint:
 * {@code userId}, {@code username}, {@code passwordHash},
 * {@code createdAt}, {@code createdBy}.
 *
 * <p>The server automatically sets {@code updatedAt} and {@code updatedBy}.
 *
 * @param fullName the new display name for the user
 * @param role     the new role to assign; hierarchy validation is performed and the employee ID prefix is regenerated
 */
public record UpdateUserRequest(

        @NotBlank(message = "Full name is required.")
        @Size(max = 150, message = "Full name must not exceed 150 characters.")
        String fullName,

        @NotNull(message = "Role is required.")
        Role role
) {
}
