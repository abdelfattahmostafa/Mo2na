package com.mo2na.controller;

import com.mo2na.config.SecurityConfig;
import com.mo2na.exceptions.GlobalExceptionHandler;
import com.mo2na.model.AccountStatus;
import com.mo2na.model.Role;
import com.mo2na.model.User;
import com.mo2na.payload.UserListSummary;
import com.mo2na.repositories.UserRepository;
import com.mo2na.security.ForcedPasswordChangeFilter;
import com.mo2na.security.JwtAuthenticationFilter;
import com.mo2na.security.RestAccessDeniedHandler;
import com.mo2na.security.RestAuthenticationEntryPoint;
import com.mo2na.service.AuditLogService;
import com.mo2na.service.JwtService;
import com.mo2na.service.RefreshTokenService;
import com.mo2na.service.UserManagementService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = UserManagementController.class)
@Import({
        SecurityConfig.class,
        JwtAuthenticationFilter.class,
        ForcedPasswordChangeFilter.class,
        RestAuthenticationEntryPoint.class,
        RestAccessDeniedHandler.class,
        JwtService.class,
        UserManagementService.class,
        GlobalExceptionHandler.class
})
@TestPropertySource(properties = {
        "application.security.jwt.secret-key=dGVzdE9ubHlLZXlGb3JUZXN0aW5nUHVycG9zZXNPbmx5",
        "application.security.jwt.expiration=86400000"
})
class UserManagementWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private UserRepository userRepository;

    @MockitoBean
    private RefreshTokenService refreshTokenService;

    @MockitoBean
    private PasswordEncoder passwordEncoder;

    @MockitoBean
    private AuditLogService auditLogService;

    @Test
    @SuppressWarnings("unchecked")
    void ownerCanListManagedManagersViaGetUsers() throws Exception {
        String token = mockUserAndIssueToken(1L, Role.OWNER, false);
        User manager = User.builder()
                .userId(10L)
                .employeeId("MGR-00001")
                .username("omar.nabil")
                .fullName("Omar Nabil")
                .passwordHash("secret-hash")
                .role(Role.MANAGER)
                .accountStatus(AccountStatus.ACTIVE)
                .mustChangePassword(true)
                .createdAt(Instant.now())
                .createdBy(1L)
                .build();

        when(userRepository.summarizeByRoles(Set.of(Role.MANAGER)))
                .thenReturn(new UserListSummary(1L, 0L, 1L, 2L));
        when(userRepository.findAll(any(Specification.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(manager)));

        mockMvc.perform(get("/api/users")
                        .param("page", "0")
                        .param("size", "8")
                        .param("includeDeleted", "false")
                        .param("sort", "createdAt")
                        .param("direction", "desc")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items[0].userId").value(10))
                .andExpect(jsonPath("$.data.items[0].employeeId").value("MGR-00001"))
                .andExpect(jsonPath("$.data.items[0].role").value("MANAGER"))
                .andExpect(jsonPath("$.data.items[0].passwordHash").doesNotExist())
                .andExpect(jsonPath("$.data.totalElements").value(1))
                .andExpect(jsonPath("$.data.summary.active").value(1))
                .andExpect(jsonPath("$.data.summary.pending").value(1))
                .andExpect(jsonPath("$.data.summary.deleted").value(2));
    }

    @Test
    @SuppressWarnings("unchecked")
    void managerCanListCashiersAndStorekeepersViaGetUsers() throws Exception {
        String token = mockUserAndIssueToken(2L, Role.MANAGER, false);
        User cashier = User.builder()
                .userId(20L)
                .employeeId("CSH-00001")
                .username("nour.adel")
                .fullName("Nour Adel")
                .passwordHash("secret-hash")
                .role(Role.CASHIER)
                .accountStatus(AccountStatus.ACTIVE)
                .mustChangePassword(false)
                .createdAt(Instant.now())
                .createdBy(2L)
                .build();
        User storekeeper = User.builder()
                .userId(21L)
                .employeeId("STK-00001")
                .username("youssef.samir")
                .fullName("Youssef Samir")
                .passwordHash("secret-hash")
                .role(Role.STOREKEEPER)
                .accountStatus(AccountStatus.DEACTIVATED)
                .mustChangePassword(true)
                .createdAt(Instant.now())
                .createdBy(2L)
                .build();

        when(userRepository.summarizeByRoles(Set.of(Role.CASHIER, Role.STOREKEEPER)))
                .thenReturn(new UserListSummary(1L, 1L, 1L, 0L));
        when(userRepository.findAll(any(Specification.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(cashier, storekeeper)));

        mockMvc.perform(get("/api/users")
                        .param("includeDeleted", "true")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items.length()").value(2))
                .andExpect(jsonPath("$.data.items[0].role").value("CASHIER"))
                .andExpect(jsonPath("$.data.items[1].role").value("STOREKEEPER"))
                .andExpect(jsonPath("$.data.summary.active").value(1))
                .andExpect(jsonPath("$.data.summary.deactivated").value(1))
                .andExpect(jsonPath("$.data.summary.pending").value(1))
                .andExpect(jsonPath("$.data.summary.deleted").value(0));
    }

    @Test
    void cashierAndStorekeeperAreForbiddenFromGetUsers() throws Exception {
        String cashierToken = mockUserAndIssueToken(3L, Role.CASHIER, false);
        String storekeeperToken = mockUserAndIssueToken(4L, Role.STOREKEEPER, false);

        mockMvc.perform(get("/api/users").header("Authorization", "Bearer " + cashierToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("FORBIDDEN"));

        mockMvc.perform(get("/api/users").header("Authorization", "Bearer " + storekeeperToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
    }

    @Test
    void unauthenticatedGetUsersReturns401() throws Exception {
        mockMvc.perform(get("/api/users"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("UNAUTHORIZED"));
    }

    @Test
    void invalidSortFieldReturns400() throws Exception {
        String ownerToken = mockUserAndIssueToken(1L, Role.OWNER, false);

        mockMvc.perform(get("/api/users")
                        .param("sort", "passwordHash")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("INVALID_SORT_FIELD"));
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
