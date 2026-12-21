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
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
@Transactional
class AuditLogVisibilityIntegrationTest {

    @Autowired
    private AuditLogService auditLogService;

    @Autowired
    private AuditLogRepository auditLogRepository;

    @Autowired
    private UserRepository userRepository;

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void nonOwnerExcludesOwnerSelfAccountEventsWhileRetainingOtherEventsAndAccurateCounts() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);

        User owner = persistUser("OWN-VIS-" + suffix, "own.vis." + suffix, "Visibility Owner " + suffix, Role.OWNER);
        User manager = persistUser("MGR-VIS-" + suffix, "mgr.vis." + suffix, "Visibility Manager " + suffix, Role.MANAGER);
        User storekeeper = persistUser("STK-VIS-" + suffix, "stk.vis." + suffix, "Visibility Storekeeper " + suffix, Role.STOREKEEPER);

        // Use a dedicated future timestamp window so list queries isolate exactly these 7 test records
        Instant windowStart = Instant.parse("2099-01-01T00:00:00Z");
        Instant windowEnd = Instant.parse("2099-01-01T01:00:00Z");

        // 1. Owner self-account password change (employeeId format) -> hidden from Manager
        AuditLog ownerSelfPasswordLog = persistLog(
                owner.getUserId(), AuditModule.IDENTITY, AuditActionType.PASSWORD_CHANGED,
                "User", owner.getEmployeeId(), windowStart.plusSeconds(10)
        );
        // 2. Owner self-account profile update (employeeId format) -> hidden from Manager
        AuditLog ownerSelfProfileLog = persistLog(
                owner.getUserId(), AuditModule.STAFF, AuditActionType.USER_UPDATED,
                "User", owner.getEmployeeId(), windowStart.plusSeconds(20)
        );
        // 3. Owner self-account password change (legacy numeric userId format) -> hidden from Manager
        AuditLog ownerSelfNumericLog = persistLog(
                owner.getUserId(), AuditModule.IDENTITY, AuditActionType.PASSWORD_CHANGED,
                "User", String.valueOf(owner.getUserId()), windowStart.plusSeconds(30)
        );
        // 4. Owner modifying another user (Manager) -> MUST stay visible to Manager
        AuditLog ownerOnManagerLog = persistLog(
                owner.getUserId(), AuditModule.IDENTITY, AuditActionType.PASSWORD_RESET,
                "User", manager.getEmployeeId(), windowStart.plusSeconds(40)
        );
        // 5. Owner modifying a non-User entity (even with matching ID) -> MUST stay visible to Manager
        AuditLog ownerOnNonUserLog = persistLog(
                owner.getUserId(), AuditModule.STAFF, AuditActionType.USER_UPDATED,
                "InventoryItem", owner.getEmployeeId(), windowStart.plusSeconds(50)
        );
        // 6. Manager modifying own User account -> MUST stay visible to Manager
        AuditLog managerSelfLog = persistLog(
                manager.getUserId(), AuditModule.IDENTITY, AuditActionType.PASSWORD_CHANGED,
                "User", manager.getEmployeeId(), windowStart.plusSeconds(60)
        );
        // 7. Storekeeper modifying own User account -> MUST stay visible to Manager
        AuditLog storekeeperSelfLog = persistLog(
                storekeeper.getUserId(), AuditModule.IDENTITY, AuditActionType.PASSWORD_CHANGED,
                "User", storekeeper.getEmployeeId(), windowStart.plusSeconds(70)
        );

        // Write-path immutability check: all 7 records exist in audit_logs table
        assertEquals(7, auditLogRepository.findAllById(List.of(
                ownerSelfPasswordLog.getAuditLogId(),
                ownerSelfProfileLog.getAuditLogId(),
                ownerSelfNumericLog.getAuditLogId(),
                ownerOnManagerLog.getAuditLogId(),
                ownerOnNonUserLog.getAuditLogId(),
                managerSelfLog.getAuditLogId(),
                storekeeperSelfLog.getAuditLogId()
        )).size());

        // --- OWNER VIEW ---
        authenticateAs(owner);

        AuditLogListResponse ownerList = auditLogService.listAuditLogs(
                0, 20, null, null, null, null, null, windowStart, windowEnd, null
        );
        assertEquals(7L, ownerList.totalElements());
        assertEquals(7, ownerList.items().size());
        Set<Long> ownerVisibleIds = ownerList.items().stream()
                .map(AuditLogResponse::auditLogId)
                .collect(Collectors.toSet());
        assertTrue(ownerVisibleIds.contains(ownerSelfPasswordLog.getAuditLogId()));
        assertTrue(ownerVisibleIds.contains(ownerSelfProfileLog.getAuditLogId()));
        assertTrue(ownerVisibleIds.contains(ownerSelfNumericLog.getAuditLogId()));
        assertTrue(ownerVisibleIds.contains(ownerOnManagerLog.getAuditLogId()));
        assertTrue(ownerVisibleIds.contains(ownerOnNonUserLog.getAuditLogId()));
        assertTrue(ownerVisibleIds.contains(managerSelfLog.getAuditLogId()));
        assertTrue(ownerVisibleIds.contains(storekeeperSelfLog.getAuditLogId()));

        AuditLogResponse ownerSelfDetail = auditLogService.getAuditLogById(ownerSelfPasswordLog.getAuditLogId());
        assertEquals(owner.getEmployeeId(), ownerSelfDetail.performedBy());
        assertEquals(owner.getEmployeeId(), ownerSelfDetail.affectedEntityId());

        AuditLogResponse ownerSelfNumericDetail = auditLogService.getAuditLogById(ownerSelfNumericLog.getAuditLogId());
        assertEquals(owner.getEmployeeId(), ownerSelfNumericDetail.affectedEntityId());

        // --- MANAGER VIEW ---
        authenticateAs(manager);

        AuditLogListResponse managerList = auditLogService.listAuditLogs(
                0, 20, null, null, null, null, null, windowStart, windowEnd, null
        );
        assertEquals(4L, managerList.totalElements());
        assertEquals(1, managerList.totalPages());
        assertEquals(4, managerList.items().size());
        Set<Long> managerVisibleIds = managerList.items().stream()
                .map(AuditLogResponse::auditLogId)
                .collect(Collectors.toSet());
        assertFalse(managerVisibleIds.contains(ownerSelfPasswordLog.getAuditLogId()));
        assertFalse(managerVisibleIds.contains(ownerSelfProfileLog.getAuditLogId()));
        assertFalse(managerVisibleIds.contains(ownerSelfNumericLog.getAuditLogId()));
        assertTrue(managerVisibleIds.contains(ownerOnManagerLog.getAuditLogId()));
        assertTrue(managerVisibleIds.contains(ownerOnNonUserLog.getAuditLogId()));
        assertTrue(managerVisibleIds.contains(managerSelfLog.getAuditLogId()));
        assertTrue(managerVisibleIds.contains(storekeeperSelfLog.getAuditLogId()));

        // Verify pagination counts are computed AFTER excluding Owner self-account rows
        AuditLogListResponse managerPage0 = auditLogService.listAuditLogs(
                0, 2, null, null, null, null, null, windowStart, windowEnd, null
        );
        AuditLogListResponse managerPage1 = auditLogService.listAuditLogs(
                1, 2, null, null, null, null, null, windowStart, windowEnd, null
        );
        assertEquals(4L, managerPage0.totalElements());
        assertEquals(2, managerPage0.totalPages());
        assertEquals(2, managerPage0.items().size());
        assertEquals(2, managerPage1.items().size());

        // Filtering explicitly by Owner as actor still hides Owner self-account events while keeping Owner->Manager & Owner->non-User
        AuditLogListResponse managerFilteredByOwner = auditLogService.listAuditLogs(
                0, 20, owner.getEmployeeId(), null, null, null, null, windowStart, windowEnd, null
        );
        assertEquals(2L, managerFilteredByOwner.totalElements());
        Set<Long> filteredIds = managerFilteredByOwner.items().stream()
                .map(AuditLogResponse::auditLogId)
                .collect(Collectors.toSet());
        assertEquals(Set.of(ownerOnManagerLog.getAuditLogId(), ownerOnNonUserLog.getAuditLogId()), filteredIds);

        // Lowercase affectedEntityId filter matches uppercase stored Entity ID
        AuditLogListResponse managerLowercaseEntityId = auditLogService.listAuditLogs(
                0, 20, null, null, null, "User", manager.getEmployeeId().toLowerCase(), windowStart, windowEnd, null
        );
        assertEquals(2L, managerLowercaseEntityId.totalElements());
        assertEquals(
                Set.of(ownerOnManagerLog.getAuditLogId(), managerSelfLog.getAuditLogId()),
                managerLowercaseEntityId.items().stream().map(AuditLogResponse::auditLogId).collect(Collectors.toSet())
        );

        // Filtering directly for Owner self-account returns empty
        AuditLogListResponse managerDirectFilter = auditLogService.listAuditLogs(
                0, 20, owner.getEmployeeId(), null, null, "User", owner.getEmployeeId(), windowStart, windowEnd, null
        );
        assertEquals(0L, managerDirectFilter.totalElements());
        assertTrue(managerDirectFilter.items().isEmpty());

        // Search query matching Owner's employeeId still excludes Owner self-account rows
        AuditLogListResponse managerSearchOwner = auditLogService.listAuditLogs(
                0, 20, null, null, null, null, null, windowStart, windowEnd, owner.getEmployeeId()
        );
        assertEquals(2L, managerSearchOwner.totalElements());
        assertEquals(
                Set.of(ownerOnManagerLog.getAuditLogId(), ownerOnNonUserLog.getAuditLogId()),
                managerSearchOwner.items().stream().map(AuditLogResponse::auditLogId).collect(Collectors.toSet())
        );

        // Direct ID lookup (IDOR protection) denies all 3 Owner self-account logs with 404
        for (AuditLog hiddenLog : List.of(ownerSelfPasswordLog, ownerSelfProfileLog, ownerSelfNumericLog)) {
            ApiException ex = assertThrows(ApiException.class,
                    () -> auditLogService.getAuditLogById(hiddenLog.getAuditLogId()));
            assertEquals(HttpStatus.NOT_FOUND, ex.getStatus());
            assertEquals("AUDIT_LOG_NOT_FOUND", ex.getCode());
        }

        // Direct ID lookup for visible logs succeeds for Manager
        assertEquals(ownerOnManagerLog.getAuditLogId(),
                auditLogService.getAuditLogById(ownerOnManagerLog.getAuditLogId()).auditLogId());
        assertEquals(ownerOnNonUserLog.getAuditLogId(),
                auditLogService.getAuditLogById(ownerOnNonUserLog.getAuditLogId()).auditLogId());
        assertEquals(managerSelfLog.getAuditLogId(),
                auditLogService.getAuditLogById(managerSelfLog.getAuditLogId()).auditLogId());
        assertEquals(storekeeperSelfLog.getAuditLogId(),
                auditLogService.getAuditLogById(storekeeperSelfLog.getAuditLogId()).auditLogId());
    }

    private void authenticateAs(User user) {
        CustomUserDetails principal = new CustomUserDetails(user);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities())
        );
    }

    private User persistUser(String employeeId, String username, String fullName, Role role) {
        return userRepository.saveAndFlush(User.builder()
                .employeeId(employeeId)
                .username(username)
                .fullName(fullName)
                .passwordHash("$2a$10$integrationTestPlaceholderHashValue000000000000000000")
                .role(role)
                .accountStatus(AccountStatus.ACTIVE)
                .mustChangePassword(false)
                .createdAt(Instant.now())
                .build());
    }

    private AuditLog persistLog(
            Long performedBy,
            AuditModule module,
            AuditActionType action,
            String entityName,
            String entityId,
            Instant performedAt
    ) {
        return auditLogRepository.saveAndFlush(AuditLog.builder()
                .performedBy(performedBy)
                .moduleName(module.name())
                .actionType(action.name())
                .affectedEntityName(entityName)
                .affectedEntityId(entityId)
                .newValues(Map.of("marker", "visibility-test"))
                .performedAt(performedAt)
                .build());
    }
}
