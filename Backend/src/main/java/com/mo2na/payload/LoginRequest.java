package com.mo2na.payload;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/**
 * Login request requiring all three identifiers/credentials together (FR-001).
 */
public record LoginRequest(
        @NotBlank(message = "username is required")
        String username,

        @NotBlank(message = "employeeId is required")
        String employeeId,

        @NotBlank(message = "password is required")
        @Size(max = 72, message = "password must not exceed 72 characters")
        String password
) {
}
