package com.mo2na.service;

import com.mo2na.exceptions.ApiException;
import com.mo2na.model.AccountStatus;
import com.mo2na.model.AuditActionType;
import com.mo2na.model.AuditLog;
import com.mo2na.model.AuditModule;
import com.mo2na.model.Role;
import com.mo2na.model.User;
import com.mo2na.payload.AuditLogListResponse;
import com.mo2na.payload.AuditLogResponse;
import com.mo2na.repositories.AuditLogRepository;
import com.mo2na.repositories.UserRepository;
import com.mo2na.security.CustomUserDetails;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AuditLogServiceTest {

    @Mock
    private AuditLogRepository auditLogRepository;

    @Mock
    private UserRepository userRepository;

    private AuditLogService auditLogService;

    @BeforeEach
    void setUp() {
        auditLogService = new AuditLogService(auditLogRepository, userRepository);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void recordDerivesPerformedByFromSecurityContextAndRedactsSecrets() {
        User actor = User.builder()
                .userId(12L)
                .employeeId("EMP-00012")
                .username("manager.ops")
                .fullName("Manager Ops")
                .passwordHash("hashed")
                .role(Role.MANAGER)
                .accountStatus(AccountStatus.ACTIVE)
                .mustChangePassword(false)
                .build();
        CustomUserDetails principal = new CustomUserDetails(actor);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities())
        );

        when(auditLogRepository.save(any(AuditLog.class))).thenAnswer(inv -> inv.getArgument(0));

        Map<String, Object> oldValues = new LinkedHashMap<>();
        oldValues.put("fullName", "Ahmed Mohamed");
        oldValues.put("passwordHash", "$2a$10$secret");

        Map<String, Object> newValues = new LinkedHashMap<>();
        newValues.put("fullName", "Ahmed Mohamed Ali");
        newValues.put("temporaryPassword", "Temp123456");
        newValues.put("refreshToken", "raw-refresh");

        AuditLog saved = auditLogService.record(
                AuditModule.STAFF,
                AuditActionType.USER_UPDATED,
                "User",
                "125",
                oldValues,
                newValues
        );

        assertEquals(12L, saved.getPerformedBy());
        assertEquals("STAFF", saved.getModuleName());
        assertEquals("USER_UPDATED", saved.getActionType());
        assertEquals("User", saved.getAffectedEntityName());
        assertEquals("125", saved.getAffectedEntityId());
        assertNotNull(saved.getPerformedAt());
        assertEquals("Ahmed Mohamed", saved.getOldValues().get("fullName"));
        assertFalse(saved.getOldValues().containsKey("passwordHash"));
        assertEquals("Ahmed Mohamed Ali", saved.getNewValues().get("fullName"));
        assertFalse(saved.getNewValues().containsKey("temporaryPassword"));
        assertFalse(saved.getNewValues().containsKey("refreshToken"));
    }

    @Test
    void recordAllowsNullPerformedByForSystemEvents() {
        when(auditLogRepository.save(any(AuditLog.class))).thenAnswer(inv -> inv.getArgument(0));

        AuditLog saved = auditLogService.record(
                null,
                AuditModule.IDENTITY,
                AuditActionType.PASSWORD_RESET,
                "User",
                "125",
                null,
                Map.of("mustChangePassword", true)
        );

        assertNull(saved.getPerformedBy());
        assertEquals("IDENTITY", saved.getModuleName());
    }

    @Test
    @SuppressWarnings("unchecked")
    void listAuditLogsEnforcesNewestFirstOrderAndResolvesEmployeeId() {
        User actor = User.builder()
                .userId(12L)
                .employeeId("MGR-00012")
                .build();
        AuditLog entry = AuditLog.builder()
                .auditLogId(901L)
                .performedBy(12L)
                .moduleName("IDENTITY")
                .actionType("PASSWORD_CHANGED")
                .affectedEntityName("User")
                .affectedEntityId("EMP-00125")
                .performedAt(Instant.parse("2026-11-28T14:30:00Z"))
                .build();

        when(userRepository.findByEmployeeId("MGR-00012")).thenReturn(Optional.of(actor));
        when(userRepository.findAllById(any())).thenReturn(List.of(actor));
        when(auditLogRepository.findAll(any(Specification.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(entry)));

        AuditLogListResponse response = auditLogService.listAuditLogs(
                0, 20, "MGR-00012", "IDENTITY", "PASSWORD_CHANGED", "User", "EMP-00125", null, null
        );

        assertEquals(1, response.items().size());
        assertEquals(901L, response.items().get(0).auditLogId());
        assertEquals("MGR-00012", response.items().get(0).performedBy());
        assertEquals("EMP-00125", response.items().get(0).affectedEntityId());

        ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        verify(auditLogRepository).findAll(any(Specification.class), pageableCaptor.capture());
        Sort sort = pageableCaptor.getValue().getSort();
        assertEquals(Sort.Direction.DESC, sort.getOrderFor("performedAt").getDirection());
        assertEquals(Sort.Direction.DESC, sort.getOrderFor("auditLogId").getDirection());
    }

    @Test
    void listAuditLogsRejectsInvalidDateRangeAndOversizedPage() {
        Instant from = Instant.parse("2026-12-01T00:00:00Z");
        Instant to = Instant.parse("2026-11-01T00:00:00Z");

        ApiException dateEx = assertThrows(ApiException.class,
                () -> auditLogService.listAuditLogs(0, 20, null, null, null, null, null, from, to));
        assertEquals(HttpStatus.BAD_REQUEST, dateEx.getStatus());
        assertEquals("INVALID_DATE_RANGE", dateEx.getCode());

        ApiException sizeEx = assertThrows(ApiException.class,
                () -> auditLogService.listAuditLogs(0, 101, null, null, null, null, null, null, null));
        assertEquals(HttpStatus.BAD_REQUEST, sizeEx.getStatus());
        assertEquals("INVALID_REQUEST", sizeEx.getCode());
    }

    @Test
    @SuppressWarnings("unchecked")
    void getAuditLogByIdReturns404WhenMissing() {
        when(auditLogRepository.findOne(any(Specification.class))).thenReturn(Optional.empty());

        ApiException ex = assertThrows(ApiException.class, () -> auditLogService.getAuditLogById(999L));
        assertEquals(HttpStatus.NOT_FOUND, ex.getStatus());
        assertEquals("AUDIT_LOG_NOT_FOUND", ex.getCode());
    }

    @Test
    @SuppressWarnings("unchecked")
    void getAuditLogByIdReturnsEntryWithEmployeeIdWhenFound() {
        User actor = User.builder().userId(1L).employeeId("EMP-00001").role(Role.OWNER).build();
        User target = User.builder().userId(23L).employeeId("CSH-00003").role(Role.CASHIER).build();
        AuditLog entry = AuditLog.builder()
                .auditLogId(55L)
                .performedBy(1L)
                .moduleName("STAFF")
                .actionType("USER_DEACTIVATED")
                .affectedEntityName("User")
                .affectedEntityId("23")
                .performedAt(Instant.now())
                .build();
        when(auditLogRepository.findOne(any(Specification.class))).thenReturn(Optional.of(entry));
        when(userRepository.findAllById(any())).thenReturn(List.of(actor, target));

        AuditLogResponse response = auditLogService.getAuditLogById(55L);
        assertEquals(55L, response.auditLogId());
        assertEquals("EMP-00001", response.performedBy());
        assertEquals("CSH-00003", response.affectedEntityId());
        assertEquals("USER_DEACTIVATED", response.actionType());
        verify(auditLogRepository).findOne(any(Specification.class));
    }

    @Test
    @SuppressWarnings("unchecked")
    void listAuditLogsSupportsSearchAcrossEntitiesAndActors() {
        User actor = User.builder().userId(12L).employeeId("MGR-00012").fullName("Abdo Abdo").build();
        AuditLog entry = AuditLog.builder()
                .auditLogId(902L)
                .performedBy(12L)
                .moduleName("STAFF")
                .actionType("USER_CREATED")
                .affectedEntityName("User")
                .affectedEntityId("CSH-00004")
                .performedAt(Instant.parse("2026-11-28T15:00:00Z"))
                .build();

        when(userRepository.findIdsMatchingSearch("%abdo%")).thenReturn(List.of(12L));
        when(userRepository.findAllById(any())).thenReturn(List.of(actor));
        when(auditLogRepository.findAll(any(Specification.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(entry)));

        AuditLogListResponse response = auditLogService.listAuditLogs(
                0, 20, null, null, null, null, null, null, null, "abdo"
        );

        assertEquals(1, response.items().size());
        assertEquals("MGR-00012", response.items().get(0).performedBy());
        verify(userRepository).findIdsMatchingSearch("%abdo%");
    }
}
