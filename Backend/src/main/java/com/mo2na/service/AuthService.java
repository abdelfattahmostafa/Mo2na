package com.mo2na.service;

import com.mo2na.exceptions.ApiException;
import com.mo2na.model.AuditActionType;
import com.mo2na.model.AuditModule;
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
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.Map;

/**
 * Handles three-field login, lockout, JWT/refresh token lifecycle, and password changes.
 */
@Service
public class AuthService {

    private static final int MAX_FAILED_ATTEMPTS = 5;
    private static final long LOCKOUT_MINUTES = 5L;

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final RefreshTokenService refreshTokenService;
    private final AuditLogService auditLogService;
    private final String dummyPasswordHash;

    public AuthService(UserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       JwtService jwtService,
                       RefreshTokenService refreshTokenService,
                       AuditLogService auditLogService) {
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
        this.refreshTokenService = refreshTokenService;
        this.auditLogService = auditLogService;
        this.dummyPasswordHash = passwordEncoder.encode("constant-time-login-check-value");
    }

    @Transactional(noRollbackFor = ApiException.class)
    public LoginResponse login(LoginRequest request) {
        String normalizedUsername = request.username().trim().toLowerCase(Locale.ROOT);
        String normalizedEmployeeId = request.employeeId().trim();
        boolean passwordTooLong = request.password().getBytes(StandardCharsets.UTF_8).length > 72;

        User user = userRepository.findByUsernameAndEmployeeId(normalizedUsername, normalizedEmployeeId)
                .orElse(null);
        if (user == null) {
            // Use a fixed-size input so even oversized guesses take a BCrypt operation.
            passwordEncoder.matches("constant-time-login-check-value", dummyPasswordHash);
            throw ApiException.unauthorized("INVALID_CREDENTIALS", "Invalid credentials.");
        }

        Instant now = Instant.now();
        if (user.getLockoutUntil() != null && now.isBefore(user.getLockoutUntil())) {
            // Perform BCrypt before responding so lockout check latency remains consistent.
            if (passwordTooLong) {
                passwordEncoder.matches("constant-time-login-check-value", dummyPasswordHash);
            } else {
                passwordEncoder.matches(request.password(), user.getPasswordHash());
            }
            throw ApiException.locked(Math.max(1L, Duration.between(now, user.getLockoutUntil()).getSeconds()));
        }
        if (user.getLockoutUntil() != null) {
            user.setFailedLoginAttempts(0);
            user.setLockoutUntil(null);
        }

        if (passwordTooLong) {
            passwordEncoder.matches("constant-time-login-check-value", dummyPasswordHash);
            recordFailedLoginAttempt(user, now);
        }
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            recordFailedLoginAttempt(user, now);
        }

        // Do not reveal account status until the caller has supplied the correct password.
        if (!user.getAccountStatus().canAuthenticate()) {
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

    private void recordFailedLoginAttempt(User user, Instant now) {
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

    @Transactional(noRollbackFor = ApiException.class)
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

    @Transactional(noRollbackFor = ApiException.class)
    public ChangePasswordResponse changePassword(Long currentUserId, ChangePasswordRequest request) {
        User user = userRepository.findByIdForUpdate(currentUserId)
                .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "Authenticated user not found."));

        if (!user.getAccountStatus().canAuthenticate()) {
            throw ApiException.forbidden("ACCOUNT_INACTIVE", "Account cannot change password.");
        }

        Instant now = Instant.now();
        boolean currentPasswordTooLong = request.currentPassword().getBytes(StandardCharsets.UTF_8).length > 72;
        if (user.getLockoutUntil() != null && now.isBefore(user.getLockoutUntil())) {
            if (currentPasswordTooLong) {
                passwordEncoder.matches("constant-time-login-check-value", dummyPasswordHash);
            } else {
                passwordEncoder.matches(request.currentPassword(), user.getPasswordHash());
            }
            throw ApiException.locked(Math.max(1L, Duration.between(now, user.getLockoutUntil()).getSeconds()));
        }
        if (user.getLockoutUntil() != null) {
            user.setFailedLoginAttempts(0);
            user.setLockoutUntil(null);
        }

        if (currentPasswordTooLong || !passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            if (currentPasswordTooLong) {
                passwordEncoder.matches("constant-time-login-check-value", dummyPasswordHash);
            }
            int attempts = user.getFailedLoginAttempts() + 1;
            user.setFailedLoginAttempts(attempts);
            if (attempts >= MAX_FAILED_ATTEMPTS) {
                user.setLockoutUntil(now.plus(LOCKOUT_MINUTES, ChronoUnit.MINUTES));
                userRepository.save(user);
                throw ApiException.locked(LOCKOUT_MINUTES * 60L);
            }
            userRepository.save(user);
            throw ApiException.badRequest("INVALID_CURRENT_PASSWORD", "Current password is incorrect.");
        }

        if (request.newPassword().getBytes(StandardCharsets.UTF_8).length > 72
                || request.confirmPassword().getBytes(StandardCharsets.UTF_8).length > 72) {
            throw ApiException.badRequest("PASSWORD_TOO_LONG", "Passwords must not exceed 72 UTF-8 bytes.");
        }

        if (!request.newPassword().equals(request.confirmPassword())) {
            throw ApiException.badRequest("PASSWORD_MISMATCH", "New password and confirmation do not match.");
        }
        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw ApiException.badRequest("PASSWORD_REUSE", "New password must be different from your current password.");
        }

        boolean previousMustChangePassword = user.isMustChangePassword();
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.setMustChangePassword(false);
        user.setFailedLoginAttempts(0);
        user.setLockoutUntil(null);
        user.setUpdatedAt(now);
        user.setUpdatedBy(currentUserId);
        userRepository.save(user);

        refreshTokenService.revokeAllForUser(currentUserId);
        String accessToken = jwtService.generateAccessToken(user);
        String refreshToken = refreshTokenService.issueToken(user);
        auditLogService.record(
                currentUserId,
                AuditModule.IDENTITY,
                AuditActionType.PASSWORD_CHANGED,
                "User",
                user.getEmployeeId(),
                Map.of("mustChangePassword", previousMustChangePassword),
                Map.of("mustChangePassword", false)
        );

        return new ChangePasswordResponse(
                "Password changed successfully.",
                false,
                accessToken,
                refreshToken,
                "Bearer",
                jwtService.getExpirationSeconds()
        );
    }

}
