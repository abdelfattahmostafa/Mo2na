package com.mo2na.payload;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Password change payload enforcing the 8-character minimum (FR-007).
 */
public record ChangePasswordRequest(
        @NotBlank(message = "currentPassword is required")
        @Size(max = 72, message = "currentPassword must not exceed 72 characters")
        String currentPassword,

        @NotBlank(message = "newPassword is required")
        @Size(min = 8, max = 72, message = "newPassword must be between 8 and 72 characters")
        String newPassword,

        @NotBlank(message = "confirmPassword is required")
        @Size(max = 72, message = "confirmPassword must not exceed 72 characters")
        String confirmPassword
) {
}
