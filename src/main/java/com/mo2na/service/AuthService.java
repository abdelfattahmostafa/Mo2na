package com.mo2na.service;

import com.mo2na.exceptions.ApiException;
import com.mo2na.model.User;
import com.mo2na.payload.ChangePasswordRequest;
import com.mo2na.payload.ChangePasswordResponse;
import com.mo2na.payload.LoginRequest;
import com.mo2na.payload.LoginResponse;
import com.mo2na.payload.LogoutRequest;
import com.mo2na.payload.RefreshTokenRequest;
import com.mo2na.payload.RefreshTokenResponse;
import com.mo2na.payload.UserSummaryResponse;
import com.mo2na.repositories.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;

/**
 * Handles three-field login, lockout, JWT/refresh token lifecycle, and password changes.
 */
@Service
@RequiredArgsConstructor
public class AuthService {

    private static final int MAX_FAILED_ATTEMPTS = 5;
    private static final long LOCKOUT_MINUTES = 5L;

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final RefreshTokenService refreshTokenService;

    @Transactional(noRollbackFor = ApiException.class)
    public LoginResponse login(LoginRequest request) {
        User user = userRepository
                .findByUsernameAndEmployeeId(request.username().trim(), request.employeeId().trim())
                .orElseThrow(() -> ApiException.unauthorized("INVALID_CREDENTIALS", "Invalid credentials."));

        if (!user.getAccountStatus().canAuthenticate()) {
            throw ApiException.forbidden("ACCOUNT_INACTIVE", "Account status does not permit login.");
        }

        Instant now = Instant.now();
        if (user.getLockoutUntil() != null) {
            if (now.isBefore(user.getLockoutUntil())) {
                long remaining = Math.max(1L, Duration.between(now, user.getLockoutUntil()).getSeconds());
                throw ApiException.locked(remaining);
            }
            user.setFailedLoginAttempts(0);
            user.setLockoutUntil(null);
        }

        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            int attempts = user.getFailedLoginAttempts() + 1;
            user.setFailedLoginAttempts(attempts);
            if (attempts >= MAX_FAILED_ATTEMPTS) {
                user.setLockoutUntil(now.plus(LOCKOUT_MINUTES, ChronoUnit.MINUTES));
                userRepository.save(user);
                throw ApiException.locked(LOCKOUT_MINUTES * 60L);
            }
            userRepository.save(user);
            throw ApiException.unauthorized("INVALID_CREDENTIALS", "Invalid credentials.");
        }

        user.setFailedLoginAttempts(0);
        user.setLockoutUntil(null);
        userRepository.save(user);

        String accessToken = jwtService.generateAccessToken(user);
        String refreshToken = refreshTokenService.issueToken(user);

        return new LoginResponse(
                accessToken,
                refreshToken,
                "Bearer",
                jwtService.getExpirationSeconds(),
                UserSummaryResponse.from(user)
        );
    }

    @Transactional
    public RefreshTokenResponse refresh(RefreshTokenRequest request) {
        RefreshTokenService.RotationResult result = refreshTokenService.validateAndRotate(request.refreshToken());
        String newAccessToken = jwtService.generateAccessToken(result.user());

        return new RefreshTokenResponse(
                newAccessToken,
                result.refreshToken(),
                "Bearer",
                jwtService.getExpirationSeconds()
        );
    }

    @Transactional
    public void logout(LogoutRequest request, Long currentUserId) {
        if (request != null && request.refreshToken() != null && !request.refreshToken().isBlank()) {
            refreshTokenService.revokeToken(request.refreshToken(), currentUserId);
        } else {
            refreshTokenService.revokeAllForUser(currentUserId);
        }
    }

    @Transactional(readOnly = true)
    public UserSummaryResponse getCurrentUser(Long currentUserId) {
        User user = userRepository.findById(currentUserId)
                .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "Authenticated user not found."));
        return UserSummaryResponse.from(user);
    }

    @Transactional
    public ChangePasswordResponse changePassword(Long currentUserId, ChangePasswordRequest request) {
        User user = userRepository.findById(currentUserId)
                .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "Authenticated user not found."));

        if (!user.getAccountStatus().canAuthenticate()) {
            throw ApiException.forbidden("ACCOUNT_INACTIVE", "Account cannot change password.");
        }

        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw ApiException.unauthorized("INVALID_CURRENT_PASSWORD", "Current password is incorrect.");
        }

        if (!request.newPassword().equals(request.confirmPassword())) {
            throw ApiException.badRequest("PASSWORD_MISMATCH", "New password and confirmation do not match.");
        }

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.setMustChangePassword(false);
        user.setUpdatedAt(Instant.now());
        user.setUpdatedBy(currentUserId);
        userRepository.save(user);

        refreshTokenService.revokeAllForUser(currentUserId);

        return new ChangePasswordResponse("Password changed successfully.", false);
    }
}
