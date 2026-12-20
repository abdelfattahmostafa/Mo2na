package com.mo2na.security;

import com.mo2na.config.SecurityConfig;
import com.mo2na.controller.AuthController;
import com.mo2na.exceptions.GlobalExceptionHandler;
import com.mo2na.model.AccountStatus;
import com.mo2na.model.Role;
import com.mo2na.model.User;
import com.mo2na.payload.ChangePasswordRequest;
import com.mo2na.payload.ChangePasswordResponse;
import com.mo2na.repositories.UserRepository;
import com.mo2na.service.AuthService;
import com.mo2na.service.JwtService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = {AuthController.class, SecurityAndRbacWebMvcTest.DummyProtectedEndpoints.class})
@Import({
        SecurityConfig.class,
        JwtAuthenticationFilter.class,
        ForcedPasswordChangeFilter.class,
        RestAuthenticationEntryPoint.class,
        RestAccessDeniedHandler.class,
        JwtService.class,
        GlobalExceptionHandler.class
})
@TestPropertySource(properties = {
        // ⚠️ TEST-ONLY key — intentionally different from the production secret.
        //    Never copy this value into application.properties.
        "application.security.jwt.secret-key=dGVzdE9ubHlLZXlGb3JUZXN0aW5nUHVycG9zZXNPbmx5",
        "application.security.jwt.expiration=86400000"
})
class SecurityAndRbacWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private AuthService authService;

    @MockitoBean
    private UserRepository userRepository;

    @TestConfiguration
    @RestController
    static class DummyProtectedEndpoints {
        @GetMapping("/api/dashboard/summary")
        public String dashboard() {
            return "ok";
        }

        @GetMapping("/api/orders/history")
        public String orders() {
            return "ok";
        }

        @GetMapping("/api/inventory/batches")
        public String inventory() {
            return "ok";
        }

        @GetMapping("/api/approvals/pending")
        public String approvals() {
            return "ok";
        }

        @GetMapping("/api/menu/items")
        public String menu() {
            return "ok";
        }
    }

    @Test
    void unauthenticatedRequestReturns401JsonEnvelope() throws Exception {
        mockMvc.perform(get("/api/dashboard/summary"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("UNAUTHORIZED"));
    }

    @Test
    void loginMissingEmployeeIdReturns400ValidationError() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "username": "owner.admin",
                                  "password": "OwnerPass123"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.success").value(false))
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));
    }

    @Test
    void ownerAllowedOnDashboardMenuAndOrdersButBlockedFromInventoryAndApprovals() throws Exception {
        String token = mockUserAndIssueToken(1L, Role.OWNER, false);

        mockMvc.perform(get("/api/dashboard/summary").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/menu/items").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/orders/history").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/inventory/batches").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
        mockMvc.perform(get("/api/approvals/pending").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
    }

    @Test
    void managerAllowedAcrossOperationalAndExecutiveEndpoints() throws Exception {
        String token = mockUserAndIssueToken(2L, Role.MANAGER, false);

        mockMvc.perform(get("/api/dashboard/summary").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/orders/history").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/inventory/batches").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/approvals/pending").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
    }

    @Test
    void cashierAllowedOnOrdersOnlyAndBlockedElsewhere() throws Exception {
        String token = mockUserAndIssueToken(3L, Role.CASHIER, false);

        mockMvc.perform(get("/api/orders/history").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/inventory/batches").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/dashboard/summary").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
    }

    @Test
    void storekeeperAllowedOnInventoryAndApprovalsAndBlockedOnOrdersAndDashboard() throws Exception {
        String token = mockUserAndIssueToken(4L, Role.STOREKEEPER, false);

        mockMvc.perform(get("/api/inventory/batches").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/approvals/pending").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/orders/history").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/dashboard/summary").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden());
    }

    @Test
    void forcedPasswordChangeBlocksBusinessEndpointsButAllowsAuthMe() throws Exception {
        String token = mockUserAndIssueToken(5L, Role.MANAGER, true);

        mockMvc.perform(get("/api/dashboard/summary").header("Authorization", "Bearer " + token))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("PASSWORD_CHANGE_REQUIRED"));

        mockMvc.perform(get("/api/auth/me").header("Authorization", "Bearer " + token))
                .andExpect(status().isOk());

        when(authService.changePassword(eq(5L), any(ChangePasswordRequest.class)))
                .thenReturn(new ChangePasswordResponse("Password changed successfully.", false, "new-access", "new-refresh", "Bearer", 900L));
        mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "currentPassword": "TempPassword1!",
                                  "newPassword": "NewPassword123",
                                  "confirmPassword": "NewPassword123"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.mustChangePassword").value(false));
    }

    @Test
    void voluntaryPasswordChangeAllowedForAuthenticatedOwnerAndValidatesMinimumLength() throws Exception {
        String token = mockUserAndIssueToken(1L, Role.OWNER, false);
        when(authService.changePassword(eq(1L), any(ChangePasswordRequest.class)))
                .thenReturn(new ChangePasswordResponse("Password changed successfully.", false, "owner-access", "owner-refresh", "Bearer", 900L));

        mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "currentPassword": "OwnerPass123",
                                  "newPassword": "UpdatedPass123",
                                  "confirmPassword": "UpdatedPass123"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.accessToken").value("owner-access"));

        mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "currentPassword": "OwnerPass123",
                                  "newPassword": "short",
                                  "confirmPassword": "short"
                                }
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("VALIDATION_ERROR"));
    }

    @Test
    void voluntaryPasswordChangeAllowedForCashierAndStorekeeper() throws Exception {
        for (Role role : new Role[]{Role.CASHIER, Role.STOREKEEPER}) {
            long userId = role == Role.CASHIER ? 3L : 4L;
            String token = mockUserAndIssueToken(userId, role, false);
            when(authService.changePassword(eq(userId), any(ChangePasswordRequest.class)))
                    .thenReturn(new ChangePasswordResponse("Password changed successfully.", false, "fresh-access", "fresh-refresh", "Bearer", 900L));

            mockMvc.perform(post("/api/auth/change-password")
                            .header("Authorization", "Bearer " + token)
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {
                                      "currentPassword": "CurrentPass123",
                                      "newPassword": "UpdatedPass123",
                                      "confirmPassword": "UpdatedPass123"
                                    }
                                    """))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.success").value(true))
                    .andExpect(jsonPath("$.data.mustChangePassword").value(false));
        }
    }

    private String mockUserAndIssueToken(Long userId, Role role, boolean mustChangePassword) {
        User user = User.builder()
                .userId(userId)
                .employeeId("EMP-0000" + userId)
                .username(role.name().toLowerCase() + ".user")
                .fullName(role.name() + " User")
                .passwordHash("hashed")
                .role(role)
                .accountStatus(AccountStatus.ACTIVE)
                .mustChangePassword(mustChangePassword)
                .createdAt(Instant.now())
                .build();
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        return jwtService.generateAccessToken(user);
    }
}
