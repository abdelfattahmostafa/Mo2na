package com.mo2na.service;

import com.mo2na.exceptions.ApiException;
import com.mo2na.model.AccountStatus;
import com.mo2na.model.Role;
import com.mo2na.model.User;
import com.mo2na.payload.ChangePasswordRequest;
import com.mo2na.payload.ChangePasswordResponse;
import com.mo2na.payload.LoginRequest;
import com.mo2na.payload.LoginResponse;
import com.mo2na.repositories.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuthServiceTest {

    private static final String TEST_SECRET = "aQ7JswmOvCmwFo4I4Kv1F6d22gg+hNqfaNCgY3MzVQY=";

    @Mock
    private UserRepository userRepository;

    @Mock
    private RefreshTokenService refreshTokenService;

    @Mock
    private AuditLogService auditLogService;

    private PasswordEncoder passwordEncoder;
    private JwtService jwtService;
    private AuthService authService;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder();
        jwtService = new JwtService(TEST_SECRET, 86400000L);
        authService = new AuthService(userRepository, passwordEncoder, jwtService, refreshTokenService, auditLogService);
    }

    @Test
    void loginSucceedsWithAllThreeMatchingCredentialsAndResetsFailures() {
        User user = activeUser(Role.MANAGER, false);
        user.setFailedLoginAttempts(3);
        when(userRepository.findByUsernameAndEmployeeId("manager.ops", "EMP-00002"))
                .thenReturn(Optional.of(user));
        when(refreshTokenService.issueToken(user)).thenReturn("raw-refresh-token");

        LoginResponse response = authService.login(new LoginRequest("manager.ops", "EMP-00002", "SecretPass123"));

        assertNotNull(response.accessToken());
        assertEquals("raw-refresh-token", response.refreshToken());
        assertEquals("Bearer", response.tokenType());
        assertEquals(86400L, response.expiresIn());
        assertEquals(0, user.getFailedLoginAttempts());
        assertNull(user.getLockoutUntil());
        assertTrue(jwtService.isTokenValid(response.accessToken()));
    }

    @Test
    void loginFailsWhenUsernameAndEmployeeIdDoNotMatchSameUser() {
        when(userRepository.findByUsernameAndEmployeeId("manager.ops", "EMP-99999"))
                .thenReturn(Optional.empty());

        ApiException ex = assertThrows(ApiException.class,
                () -> authService.login(new LoginRequest("manager.ops", "EMP-99999", "SecretPass123")));

        assertEquals(HttpStatus.UNAUTHORIZED, ex.getStatus());
        assertEquals("INVALID_CREDENTIALS", ex.getCode());
    }

    @Test
    void loginLocksAccountAfterFiveConsecutiveFailures() {
        User user = activeUser(Role.CASHIER, false);
        when(userRepository.findByUsernameAndEmployeeId("manager.ops", "EMP-00002"))
                .thenReturn(Optional.of(user));

        for (int i = 1; i <= 4; i++) {
            ApiException ex = assertThrows(ApiException.class,
                    () -> authService.login(new LoginRequest("manager.ops", "EMP-00002", "WrongPass")));
            assertEquals(HttpStatus.UNAUTHORIZED, ex.getStatus());
            assertEquals(i, user.getFailedLoginAttempts());
        }

        ApiException lockEx = assertThrows(ApiException.class,
                () -> authService.login(new LoginRequest("manager.ops", "EMP-00002", "WrongPass")));
        assertEquals(HttpStatus.LOCKED, lockEx.getStatus());
        assertEquals("ACCOUNT_LOCKED", lockEx.getCode());
        assertNotNull(user.getLockoutUntil());

        ApiException duringLockEx = assertThrows(ApiException.class,
                () -> authService.login(new LoginRequest("manager.ops", "EMP-00002", "SecretPass123")));
        assertEquals(HttpStatus.LOCKED, duringLockEx.getStatus());
    }

    @Test
    void loginRejectsDeactivatedOrDeletedAccounts() {
        User user = activeUser(Role.STOREKEEPER, false);
        user.setAccountStatus(AccountStatus.DELETED);
        when(userRepository.findByUsernameAndEmployeeId("manager.ops", "EMP-00002"))
                .thenReturn(Optional.of(user));

        ApiException ex = assertThrows(ApiException.class,
                () -> authService.login(new LoginRequest("manager.ops", "EMP-00002", "SecretPass123")));

        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
        assertEquals("ACCOUNT_INACTIVE", ex.getCode());
    }

    @Test
    void changePasswordClearsMustChangeFlagUpdatesAuditAndRevokesTokens() {
        User user = activeUser(Role.CASHIER, true);
        when(userRepository.findById(10L)).thenReturn(Optional.of(user));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        ChangePasswordResponse response = authService.changePassword(
                10L,
                new ChangePasswordRequest("SecretPass123", "NewStrongPass123", "NewStrongPass123")
        );

        assertFalse(response.mustChangePassword());
        assertFalse(user.isMustChangePassword());
        assertTrue(passwordEncoder.matches("NewStrongPass123", user.getPasswordHash()));
        assertNotNull(user.getUpdatedAt());
        assertEquals(10L, user.getUpdatedBy());
        verify(refreshTokenService).revokeAllForUser(10L);
    }

    @Test
    void loginAllowsAccessAfterLockoutWindowExpires() {
        User user = activeUser(Role.CASHIER, false);
        user.setFailedLoginAttempts(5);
        user.setLockoutUntil(Instant.now().minus(1, ChronoUnit.MINUTES));
        when(userRepository.findByUsernameAndEmployeeId("manager.ops", "EMP-00002"))
                .thenReturn(Optional.of(user));
        when(refreshTokenService.issueToken(user)).thenReturn("new-refresh");

        LoginResponse response = authService.login(new LoginRequest("manager.ops", "EMP-00002", "SecretPass123"));

        assertNotNull(response.accessToken());
        assertEquals(0, user.getFailedLoginAttempts());
        assertNull(user.getLockoutUntil());
    }

    private User activeUser(Role role, boolean mustChangePassword) {
        return User.builder()
                .userId(10L)
                .username("manager.ops")
                .employeeId("EMP-00002")
                .fullName("Test User")
                .passwordHash(passwordEncoder.encode("SecretPass123"))
                .role(role)
                .accountStatus(AccountStatus.ACTIVE)
                .mustChangePassword(mustChangePassword)
                .createdAt(Instant.now())
                .build();
    }
}
