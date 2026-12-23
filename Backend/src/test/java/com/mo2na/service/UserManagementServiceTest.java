package com.mo2na.service;

import com.mo2na.exceptions.ApiException;
import com.mo2na.model.AccountStatus;
import com.mo2na.model.Role;
import com.mo2na.model.User;
import com.mo2na.payload.CreateUserRequest;
import com.mo2na.payload.CreateUserResponse;
import com.mo2na.payload.UserListResponse;
import com.mo2na.payload.UserListSummary;
import com.mo2na.repositories.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class UserManagementServiceTest {

    @Mock
    private UserRepository userRepository;

    @Mock
    private PasswordEncoder passwordEncoder;

    @Mock
    private RefreshTokenService refreshTokenService;

    @Mock
    private AuditLogService auditLogService;

    private UserManagementService userManagementService;

    @BeforeEach
    void setUp() {
        userManagementService = new UserManagementService(
                userRepository, passwordEncoder, refreshTokenService, auditLogService
        );
    }

    @Test
    @SuppressWarnings("unchecked")
    void ownerListsOnlyManagersWithSummaryAndStableSort() {
        User manager = sampleUser(2L, "MGR-00001", "omar.nabil", "Omar Nabil", Role.MANAGER, AccountStatus.ACTIVE, false);
        UserListSummary expectedSummary = new UserListSummary(1L, 0L, 0L, 0L);

        when(userRepository.summarizeByRoles(Set.of(Role.MANAGER))).thenReturn(expectedSummary);
        when(userRepository.findAll(any(Specification.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(manager)));

        UserListResponse response = userManagementService.listUsers(
                Role.OWNER, 0, 8, null, null, null, "createdAt", "desc"
        );

        assertEquals(1, response.items().size());
        assertEquals(Role.MANAGER, response.items().get(0).role());
        assertEquals("Omar Nabil", response.items().get(0).fullName());
        assertEquals(expectedSummary, response.summary());
        assertEquals(1L, response.totalElements());

        ArgumentCaptor<Pageable> pageableCaptor = ArgumentCaptor.forClass(Pageable.class);
        verify(userRepository).findAll(any(Specification.class), pageableCaptor.capture());
        Pageable pageable = pageableCaptor.getValue();
        assertEquals(0, pageable.getPageNumber());
        assertEquals(8, pageable.getPageSize());
        assertEquals(Sort.Direction.DESC, pageable.getSort().getOrderFor("createdAt").getDirection());
        assertEquals(Sort.Direction.ASC, pageable.getSort().getOrderFor("userId").getDirection());
    }

    @Test
    @SuppressWarnings("unchecked")
    void managerListsCashiersAndStorekeepers() {
        User cashier = sampleUser(3L, "CSH-00001", "nour.adel", "Nour Adel", Role.CASHIER, AccountStatus.ACTIVE, true);
        User storekeeper = sampleUser(4L, "STK-00001", "youssef.samir", "Youssef Samir", Role.STOREKEEPER, AccountStatus.DEACTIVATED, false);
        UserListSummary expectedSummary = new UserListSummary(1L, 1L, 1L, 0L);

        when(userRepository.summarizeByRoles(Set.of(Role.CASHIER, Role.STOREKEEPER))).thenReturn(expectedSummary);
        when(userRepository.findAll(any(Specification.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of(cashier, storekeeper)));

        UserListResponse response = userManagementService.listUsers(
                Role.MANAGER, 0, 20, "  nour ", null, null, "fullName", "asc"
        );

        assertEquals(2, response.items().size());
        assertEquals(expectedSummary, response.summary());
        verify(userRepository).summarizeByRoles(Set.of(Role.CASHIER, Role.STOREKEEPER));
        verify(userRepository).findAll(any(Specification.class), any(Pageable.class));
    }

    @Test
    @SuppressWarnings("unchecked")
    void ownerFilteringByCashierRoleReturnsEmptyPageWithoutLeakingRecords() {
        UserListSummary expectedSummary = new UserListSummary(2L, 1L, 0L, 1L);
        when(userRepository.summarizeByRoles(Set.of(Role.MANAGER))).thenReturn(expectedSummary);

        UserListResponse response = userManagementService.listUsers(
                Role.OWNER, 0, 8, null, Role.CASHIER, null, "createdAt", "desc"
        );

        assertTrue(response.items().isEmpty());
        assertEquals(0L, response.totalElements());
        assertEquals(0, response.totalPages());
        assertEquals(expectedSummary, response.summary());
        verify(userRepository, never()).findAll(any(Specification.class), any(Pageable.class));
    }

    @Test
    void nonPrivilegedRolesCannotListUsers() {
        ApiException cashierEx = assertThrows(ApiException.class, () ->
                userManagementService.listUsers(Role.CASHIER, 0, 10, null, null, null, "createdAt", "desc"));
        assertEquals(HttpStatus.FORBIDDEN, cashierEx.getStatus());

        ApiException storekeeperEx = assertThrows(ApiException.class, () ->
                userManagementService.listUsers(Role.STOREKEEPER, 0, 10, null, null, null, "createdAt", "desc"));
        assertEquals(HttpStatus.FORBIDDEN, storekeeperEx.getStatus());
    }

    @Test
    void invalidPaginationOrSortThrowsBadRequest() {
        assertEquals(HttpStatus.BAD_REQUEST, assertThrows(ApiException.class, () ->
                userManagementService.listUsers(Role.OWNER, -1, 10, null, null, null, "createdAt", "desc")).getStatus());

        assertEquals(HttpStatus.BAD_REQUEST, assertThrows(ApiException.class, () ->
                userManagementService.listUsers(Role.OWNER, 0, 101, null, null, null, "createdAt", "desc")).getStatus());

        assertEquals(HttpStatus.BAD_REQUEST, assertThrows(ApiException.class, () ->
                userManagementService.listUsers(Role.OWNER, 0, 10, null, null, null, "passwordHash", "desc")).getStatus());

        assertEquals(HttpStatus.BAD_REQUEST, assertThrows(ApiException.class, () ->
                userManagementService.listUsers(Role.OWNER, 0, 10, null, null, null, "createdAt", "sideways")).getStatus());
    }

    @Test
    @SuppressWarnings("unchecked")
    void emptyRepositorySummaryDefaultsToZeros() {
        when(userRepository.summarizeByRoles(Set.of(Role.MANAGER))).thenReturn(null);
        when(userRepository.findAll(any(Specification.class), any(Pageable.class)))
                .thenReturn(Page.empty());

        UserListResponse response = userManagementService.listUsers(
                Role.OWNER, 0, 8, null, null, AccountStatus.ACTIVE, null, null
        );

        assertEquals(0L, response.summary().active());
        assertEquals(0L, response.summary().deactivated());
        assertEquals(0L, response.summary().pending());
        assertEquals(0L, response.summary().deleted());
        assertTrue(response.items().isEmpty());
    }

    @Test
    void createUserGeneratesInitialsUsernameAndIncrementsSequentiallyOnCollision() {
        User ownerAnchor = sampleUser(1L, "OWN-00001", "owner", "System Owner", Role.OWNER, AccountStatus.ACTIVE, false);
        when(userRepository.findFirstByRoleOrderByUserIdAsc(Role.OWNER)).thenReturn(Optional.of(ownerAnchor));
        when(userRepository.countByRole(Role.MANAGER)).thenReturn(0L);
        when(userRepository.existsByEmployeeId("MGR-00001")).thenReturn(false);
        when(userRepository.existsByUsername("zk001")).thenReturn(true);
        when(userRepository.existsByUsername("zk002")).thenReturn(false);
        when(passwordEncoder.encode(any())).thenReturn("encoded-temp-password");
        when(userRepository.save(any(User.class))).thenAnswer(invocation -> {
            User u = invocation.getArgument(0);
            u.setUserId(10L);
            return u;
        });

        CreateUserResponse created = userManagementService.createUser(
                1L, Role.OWNER, new CreateUserRequest("zeyad khaled salama", Role.MANAGER)
        );

        assertEquals("zk002", created.username());
        assertEquals("MGR-00001", created.employeeId());
        verify(userRepository).existsByUsername("zk001");
        verify(userRepository).existsByUsername("zk002");
    }

    private User sampleUser(
            Long userId,
            String employeeId,
            String username,
            String fullName,
            Role role,
            AccountStatus status,
            boolean mustChangePassword
    ) {
        return User.builder()
                .userId(userId)
                .employeeId(employeeId)
                .username(username)
                .fullName(fullName)
                .passwordHash("hashed")
                .role(role)
                .accountStatus(status)
                .mustChangePassword(mustChangePassword)
                .createdAt(Instant.now())
                .createdBy(1L)
                .build();
    }
}
