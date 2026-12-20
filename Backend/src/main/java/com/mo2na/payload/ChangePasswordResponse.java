package com.mo2na.payload;

public record ChangePasswordResponse(
        String message,
        boolean mustChangePassword,
        String accessToken,
        String refreshToken,
        String tokenType,
        long expiresIn
) {
}
