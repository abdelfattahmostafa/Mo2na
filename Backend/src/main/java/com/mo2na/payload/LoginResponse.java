package com.mo2na.payload;

/**
 * Authentication response returned on successful login.
 */
public record LoginResponse(
        String accessToken,
        String refreshToken,
        String tokenType,
        long expiresIn,
        UserSummaryResponse user
) {
}
