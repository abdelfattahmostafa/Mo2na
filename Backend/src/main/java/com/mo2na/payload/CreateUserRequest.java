package com.mo2na.payload;

import com.mo2na.model.Role;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Request body for the staff-creation endpoint ({@code POST /api/users}).
 *
 * <p>The caller (OWNER or MANAGER) provides only:
 * <ul>
 *   <li>{@code fullName} — the new employee's display name.</li>
 *   <li>{@code role}     — the role to assign; hierarchy validation is performed in the
 *                          service layer.</li>
 * </ul>
 *
 * <p>All credentials (username, employeeId, temporaryPassword) are generated automatically.
 */
public record CreateUserRequest(

        @NotBlank(message = "Full name is required.")
        @Size(max = 150, message = "Full name must not exceed 150 characters.")
        String fullName,

        @NotNull(message = "Role is required.")
        Role role
) {
}
