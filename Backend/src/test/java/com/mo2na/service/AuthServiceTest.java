package com.mo2na.service;

import com.mo2na.exceptions.ApiException;
import com.mo2na.model.AccountStatus;
import com.mo2na.model.AuditActionType;
import com.mo2na.model.AuditModule;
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
import java.util.Map;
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

        assertEquals(HttpStatus.UNAUTHORIZED, ex.getStatus());
        assertEquals("INVALID_CREDENTIALS", ex.getCode());
    }

    @Test
    void changePasswordClearsMustChangeFlagUpdatesAuditAndRotatesTokens() {
        User user = activeUser(Role.CASHIER, true);
        when(userRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(user));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(refreshTokenService.issueToken(user)).thenReturn("rotated-refresh-token");

        ChangePasswordResponse response = authService.changePassword(
                10L,
                new ChangePasswordRequest("SecretPass123", "NewStrongPass123", "NewStrongPass123")
        );

        assertFalse(response.mustChangePassword());
        assertFalse(user.isMustChangePassword());
        assertNotNull(response.accessToken());
        assertEquals("rotated-refresh-token", response.refreshToken());
        assertEquals("Bearer", response.tokenType());
        assertTrue(passwordEncoder.matches("NewStrongPass123", user.getPasswordHash()));
        assertNotNull(user.getUpdatedAt());
        assertEquals(10L, user.getUpdatedBy());
        verify(refreshTokenService).revokeAllForUser(10L);
        verify(refreshTokenService).issueToken(user);
        verify(auditLogService).record(
                10L,
                AuditModule.IDENTITY,
                AuditActionType.PASSWORD_CHANGED,
                "User",
                "EMP-00002",
                Map.of("mustChangePassword", true),
                Map.of("mustChangePassword", false)
        );
    }

    @Test
    void voluntaryChangePasswordSucceedsForOwnerAndManagerWithoutForcingFlag() {
        User owner = activeUser(Role.OWNER, false);
        owner.setUserId(1L);
        owner.setEmployeeId("EMP-00001");
        when(userRepository.findByIdForUpdate(1L)).thenReturn(Optional.of(owner));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));
        when(refreshTokenService.issueToken(owner)).thenReturn("owner-fresh-refresh");

        ChangePasswordResponse ownerResponse = authService.changePassword(
                1L,
                new ChangePasswordRequest("SecretPass123", "OwnerNewPass123", "OwnerNewPass123")
        );

        assertFalse(ownerResponse.mustChangePassword());
        assertFalse(owner.isMustChangePassword());
        assertNotNull(ownerResponse.accessToken());
        assertEquals("owner-fresh-refresh", ownerResponse.refreshToken());
        assertTrue(passwordEncoder.matches("OwnerNewPass123", owner.getPasswordHash()));
        verify(refreshTokenService).revokeAllForUser(1L);
        verify(auditLogService).record(
                1L,
                AuditModule.IDENTITY,
                AuditActionType.PASSWORD_CHANGED,
                "User",
                "EMP-00001",
                Map.of("mustChangePassword", false),
                Map.of("mustChangePassword", false)
        );

        User manager = activeUser(Role.MANAGER, false);
        manager.setUserId(2L);
        manager.setEmployeeId("MGR-00002");
        when(userRepository.findByIdForUpdate(2L)).thenReturn(Optional.of(manager));
        when(refreshTokenService.issueToken(manager)).thenReturn("manager-fresh-refresh");

        ChangePasswordResponse managerResponse = authService.changePassword(
                2L,
                new ChangePasswordRequest("SecretPass123", "ManagerNewPass123", "ManagerNewPass123")
        );

        assertFalse(managerResponse.mustChangePassword());
        assertTrue(passwordEncoder.matches("ManagerNewPass123", manager.getPasswordHash()));
        verify(auditLogService).record(
                2L,
                AuditModule.IDENTITY,
                AuditActionType.PASSWORD_CHANGED,
                "User",
                "MGR-00002",
                Map.of("mustChangePassword", false),
                Map.of("mustChangePassword", false)
        );
    }

    @Test
    void changePasswordReturns400OnWrongCurrentPasswordAndPasswordReuse() {
        User user = activeUser(Role.OWNER, false);
        when(userRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(user));
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        ApiException wrongCurrent = assertThrows(ApiException.class, () -> authService.changePassword(
                10L,
                new ChangePasswordRequest("WrongCurrent1", "NewStrongPass123", "NewStrongPass123")
        ));
        assertEquals(HttpStatus.BAD_REQUEST, wrongCurrent.getStatus());
        assertEquals("INVALID_CURRENT_PASSWORD", wrongCurrent.getCode());

        ApiException reuse = assertThrows(ApiException.class, () -> authService.changePassword(
                10L,
                new ChangePasswordRequest("SecretPass123", "SecretPass123", "SecretPass123")
        ));
        assertEquals(HttpStatus.BAD_REQUEST, reuse.getStatus());
        assertEquals("PASSWORD_REUSE", reuse.getCode());
    }

    @Test
    void changePasswordRejectsInactiveAccounts() {
        User user = activeUser(Role.MANAGER, false);
        user.setAccountStatus(AccountStatus.DEACTIVATED);
        when(userRepository.findByIdForUpdate(10L)).thenReturn(Optional.of(user));

        ApiException ex = assertThrows(ApiException.class, () -> authService.changePassword(
                10L,
                new ChangePasswordRequest("SecretPass123", "NewStrongPass123", "NewStrongPass123")
        ));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatus());
        assertEquals("ACCOUNT_INACTIVE", ex.getCode());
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
