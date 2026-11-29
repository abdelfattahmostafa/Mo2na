package com.mo2na.security;

import com.mo2na.exceptions.ApiException;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

/**
 * Utility to resolve the currently authenticated user from SecurityContextHolder.
 */
public final class SecurityUtils {

    private SecurityUtils() {
    }

    public static CustomUserDetails getCurrentUser() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !(authentication.getPrincipal() instanceof CustomUserDetails principal)) {
            throw ApiException.unauthorized("UNAUTHORIZED", "Authentication is required.");
        }
        return principal;
    }

    public static Long getCurrentUserId() {
        return getCurrentUser().getUserId();
    }
}
