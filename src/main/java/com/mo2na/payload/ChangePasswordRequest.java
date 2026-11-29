package com.mo2na.payload;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Password change payload enforcing the 8-character minimum (FR-007).
 */
public record ChangePasswordRequest(
        @NotBlank(message = "currentPassword is required")
        String currentPassword,

        @NotBlank(message = "newPassword is required")
        @Size(min = 8, message = "newPassword must be at least 8 characters")
        String newPassword,

        @NotBlank(message = "confirmPassword is required")
        String confirmPassword
) {
}
