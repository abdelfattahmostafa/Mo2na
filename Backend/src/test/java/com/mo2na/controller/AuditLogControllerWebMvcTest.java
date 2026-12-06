package com.mo2na.controller;

import com.mo2na.config.SecurityConfig;
import com.mo2na.exceptions.ApiException;
import com.mo2na.exceptions.GlobalExceptionHandler;
import com.mo2na.model.AccountStatus;
import com.mo2na.model.Role;
import com.mo2na.model.User;
import com.mo2na.payload.AuditLogListResponse;
import com.mo2na.payload.AuditLogResponse;
import com.mo2na.repositories.UserRepository;
import com.mo2na.security.ForcedPasswordChangeFilter;
import com.mo2na.security.JwtAuthenticationFilter;
import com.mo2na.security.RestAccessDeniedHandler;
import com.mo2na.security.RestAuthenticationEntryPoint;
import com.mo2na.service.AuditLogService;
import com.mo2na.service.JwtService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = AuditLogController.class)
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
        "application.security.jwt.secret-key=aQ7JswmOvCmwFo4I4Kv1F6d22gg+hNqfaNCgY3MzVQY=",
        "application.security.jwt.expiration=86400000"
})
class AuditLogControllerWebMvcTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private JwtService jwtService;

    @MockitoBean
    private AuditLogService auditLogService;

    @MockitoBean
    private UserRepository userRepository;

    @Test
    void ownerAndManagerCanListAndGetAuditLogs() throws Exception {
        String ownerToken = mockUserAndIssueToken(1L, Role.OWNER);
        String managerToken = mockUserAndIssueToken(2L, Role.MANAGER);

        AuditLogResponse item = new AuditLogResponse(
                901L, "EMP-00001", "STAFF", "USER_CREATED", "User", "MGR-00001",
                null, Map.of("role", "MANAGER"), Instant.parse("2026-11-28T14:30:00Z")
        );
        when(auditLogService.listAuditLogs(anyInt(), anyInt(), any(), any(), any(), any(), any(), any(), any(), any()))
                .thenReturn(new AuditLogListResponse(List.of(item), 0, 20, 1L, 1));
        when(auditLogService.getAuditLogById(901L)).thenReturn(item);

        mockMvc.perform(get("/api/audit-logs").header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.items[0].auditLogId").value(901))
                .andExpect(jsonPath("$.data.items[0].performedBy").value("EMP-00001"))
                .andExpect(jsonPath("$.data.items[0].affectedEntityId").value("MGR-00001"));

        mockMvc.perform(get("/api/audit-logs/901").header("Authorization", "Bearer " + managerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true))
                .andExpect(jsonPath("$.data.moduleName").value("STAFF"));
    }

    @Test
    void cashierAndStorekeeperReceive403AndUnauthenticatedReceives401() throws Exception {
        String cashierToken = mockUserAndIssueToken(3L, Role.CASHIER);
        String storekeeperToken = mockUserAndIssueToken(4L, Role.STOREKEEPER);

        mockMvc.perform(get("/api/audit-logs"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("UNAUTHORIZED"));

        mockMvc.perform(get("/api/audit-logs").header("Authorization", "Bearer " + cashierToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("FORBIDDEN"));

        mockMvc.perform(get("/api/audit-logs/901").header("Authorization", "Bearer " + storekeeperToken))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("FORBIDDEN"));
    }

    @Test
    void unknownAuditLogIdReturns404() throws Exception {
        String ownerToken = mockUserAndIssueToken(1L, Role.OWNER);
        when(auditLogService.getAuditLogById(9999L))
                .thenThrow(ApiException.notFound("AUDIT_LOG_NOT_FOUND", "Audit log record not found."));

        mockMvc.perform(get("/api/audit-logs/9999").header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.error.code").value("AUDIT_LOG_NOT_FOUND"));
    }

    @Test
    void writeAndDeleteOperationsAreNotExposedOnAuditLogsEndpoint() throws Exception {
        String ownerToken = mockUserAndIssueToken(1L, Role.OWNER);

        mockMvc.perform(post("/api/audit-logs")
                        .header("Authorization", "Bearer " + ownerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isMethodNotAllowed());

        mockMvc.perform(delete("/api/audit-logs/901")
                        .header("Authorization", "Bearer " + ownerToken))
                .andExpect(status().isMethodNotAllowed());
    }

    private String mockUserAndIssueToken(Long userId, Role role) {
        User user = User.builder()
                .userId(userId)
                .employeeId("EMP-0000" + userId)
                .username(role.name().toLowerCase() + ".user")
                .fullName(role.name() + " User")
                .passwordHash("hashed")
                .role(role)
                .accountStatus(AccountStatus.ACTIVE)
                .mustChangePassword(false)
                .createdAt(Instant.now())
                .build();
        when(userRepository.findById(userId)).thenReturn(Optional.of(user));
        return jwtService.generateAccessToken(user);
    }
}
