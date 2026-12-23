package com.mo2na.service;

import com.mo2na.model.AccountStatus;
import com.mo2na.model.Role;
import com.mo2na.model.User;
import com.mo2na.payload.UserListResponse;
import com.mo2na.repositories.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
@Transactional
class UserManagementIntegrationTest {

    @Autowired
    private UserManagementService userManagementService;

    @Autowired
    private UserRepository userRepository;

    @Test
    void listUsersEnforcesHierarchyAndExecutesPostgresSearchAndSummary() {
        String suffix = UUID.randomUUID().toString().substring(0, 8);

        User manager = persistUser("MGR-IT-" + suffix, "mgr." + suffix, "Integration Manager " + suffix,
                Role.MANAGER, AccountStatus.ACTIVE, true);
        User deletedManager = persistUser("MGR-DEL-" + suffix, "mgr.del." + suffix, "Deleted Manager " + suffix,
                Role.MANAGER, AccountStatus.DELETED, false);
        User cashier = persistUser("CSH-IT-" + suffix, "csh." + suffix, "Integration Cashier " + suffix,
                Role.CASHIER, AccountStatus.ACTIVE, false);
        User storekeeper = persistUser("STK-IT-" + suffix, "stk." + suffix, "Integration Storekeeper " + suffix,
                Role.STOREKEEPER, AccountStatus.DEACTIVATED, true);

        // Default (includeDeleted = false) excludes soft-deleted accounts on the server
        UserListResponse ownerResult = userManagementService.listUsers(
                Role.OWNER, 0, 20, suffix, null, null, false, "createdAt", "desc"
        );
        assertEquals(1, ownerResult.items().size());
        assertEquals(manager.getUserId(), ownerResult.items().get(0).userId());
        assertTrue(ownerResult.items().stream().allMatch(u -> u.role() == Role.MANAGER));
        assertTrue(ownerResult.summary().active() >= 1);
        assertTrue(ownerResult.summary().deleted() >= 1);

        // includeDeleted = true returns both active and soft-deleted managers
        UserListResponse ownerWithDeleted = userManagementService.listUsers(
                Role.OWNER, 0, 20, suffix, null, null, true, "employeeId", "asc"
        );
        assertEquals(2, ownerWithDeleted.items().size());
        assertEquals(deletedManager.getUserId(), ownerWithDeleted.items().get(0).userId());
        assertEquals(manager.getUserId(), ownerWithDeleted.items().get(1).userId());

        // Explicit accountStatus = DELETED works even when includeDeleted = false
        UserListResponse deletedOnly = userManagementService.listUsers(
                Role.OWNER, 0, 20, suffix, null, AccountStatus.DELETED, false, "createdAt", "desc"
        );
        assertEquals(1, deletedOnly.items().size());
        assertEquals(deletedManager.getUserId(), deletedOnly.items().get(0).userId());

        UserListResponse managerResult = userManagementService.listUsers(
                Role.MANAGER, 0, 20, suffix, null, null, "employeeId", "asc"
        );
        assertEquals(2, managerResult.items().size());
        assertEquals(cashier.getUserId(), managerResult.items().get(0).userId());
        assertEquals(storekeeper.getUserId(), managerResult.items().get(1).userId());
        assertTrue(managerResult.items().stream()
                .allMatch(u -> u.role() == Role.CASHIER || u.role() == Role.STOREKEEPER));

        UserListResponse deactivatedOnly = userManagementService.listUsers(
                Role.MANAGER, 0, 20, suffix, Role.STOREKEEPER, AccountStatus.DEACTIVATED, "createdAt", "desc"
        );
        assertEquals(1, deactivatedOnly.items().size());
        assertEquals(storekeeper.getUserId(), deactivatedOnly.items().get(0).userId());
    }

    private User persistUser(
            String employeeId,
            String username,
            String fullName,
            Role role,
            AccountStatus status,
            boolean mustChangePassword
    ) {
        return userRepository.saveAndFlush(User.builder()
                .employeeId(employeeId)
                .username(username)
                .fullName(fullName)
                .passwordHash("$2a$10$integrationTestPlaceholderHashValue000000000000000000")
                .role(role)
                .accountStatus(status)
                .mustChangePassword(mustChangePassword)
                .createdAt(Instant.now())
                .build());
    }
}
