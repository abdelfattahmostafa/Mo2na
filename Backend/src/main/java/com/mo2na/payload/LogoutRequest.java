package com.mo2na.payload;

public record LogoutRequest(
        String refreshToken
) {
}
