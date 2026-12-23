package com.mo2na.service;

import com.mo2na.exceptions.ApiException;
import com.mo2na.model.AccountStatus;
import com.mo2na.model.AuditActionType;
import com.mo2na.model.AuditModule;
import com.mo2na.model.Role;
import com.mo2na.model.User;
import com.mo2na.payload.ChangeAccountStatusRequest;
import com.mo2na.payload.ChangeAccountStatusResponse;
import com.mo2na.payload.CreateUserRequest;
import com.mo2na.payload.CreateUserResponse;
import com.mo2na.payload.ResetPasswordResponse;
import com.mo2na.payload.UpdateUserRequest;
import com.mo2na.payload.UserListResponse;
import com.mo2na.payload.UserListSummary;
import com.mo2na.payload.UserProfileResponse;
import com.mo2na.repositories.UserRepository;
import com.mo2na.util.TemporaryPasswordGenerator;
import com.mo2na.util.UsernameGenerator;
import jakarta.persistence.criteria.Predicate;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;


/**
 * Handles hierarchical staff management: creation, password reset, soft-deletion,
 * and account-status transitions.
 *
 * <p>Role hierarchy (applies to all operations):
 * <ul>
 *   <li>OWNER  may manage MANAGER accounts only.</li>
 *   <li>MANAGER may manage CASHIER and STOREKEEPER accounts only.</li>
 * </ul>
 *
 * <p>For each new account the service auto-generates:
 * <ul>
 *   <li>a unique {@code employeeId}  — role-prefixed zero-padded counter</li>
 *   <li>a unique {@code username}    — first two name initials + 3-digit sequence ({@code zk001}, {@code zk002}, …)</li>
 *   <li>a {@code temporaryPassword}  — 12-char random alphanumeric (returned once, never stored plain)</li>
 * </ul>
 *
 * <p>Allowed {@link AccountStatus} transitions:
 * <pre>
 *   ACTIVE      → DEACTIVATED, DELETED
 *   DEACTIVATED → ACTIVE, DELETED
 *   DELETED     → (none — terminal state)
 * </pre>
 */
@Service
@RequiredArgsConstructor
public class UserManagementService {

    private static final Set<Role> ROLES_MANAGEABLE_BY_OWNER   = Set.of(Role.MANAGER);
    private static final Set<Role> ROLES_MANAGEABLE_BY_MANAGER = Set.of(Role.CASHIER, Role.STOREKEEPER);
    private static final int       MAX_PAGE_SIZE               = 100;
    private static final String    DEFAULT_SORT_FIELD          = "createdAt";
    private static final Set<String> ALLOWED_SORT_FIELDS       = Set.of(
            "userId", "employeeId", "fullName", "username",
            "role", "accountStatus", "mustChangePassword", "createdAt"
    );

    /**
     * Permitted account-status transitions keyed by the current status.
     * DELETED is a terminal state; no outbound transitions are allowed.
     */
    private static final Map<AccountStatus, Set<AccountStatus>> ALLOWED_TRANSITIONS = Map.of(
            AccountStatus.ACTIVE,      Set.of(AccountStatus.DEACTIVATED, AccountStatus.DELETED),
            AccountStatus.DEACTIVATED, Set.of(AccountStatus.ACTIVE,      AccountStatus.DELETED),
            AccountStatus.DELETED,     Set.of()
    );

    private final UserRepository     userRepository;
    private final PasswordEncoder    passwordEncoder;
    private final RefreshTokenService refreshTokenService;
    private final AuditLogService    auditLogService;

    /**
     * Creates a new staff member under the caller's authority.
     *
     * @param callerId   the {@code userId} of the authenticated creator
     * @param callerRole the {@code role} of the authenticated creator
     * @param request    the creation request (fullName + target role)
     * @return a response containing all generated credentials, including the one-time temporary password
     * @throws ApiException 403 if the caller is not permitted to create the requested role
     * @throws ApiException 409 if a unique-constraint collision cannot be resolved (should not happen in practice)
     */
    @Transactional
    public CreateUserResponse createUser(Long callerId, Role callerRole, CreateUserRequest request) {
        validateManagementPermission(callerRole, request.role(), "create");
        lockEmployeeIdAllocation();

        String employeeId        = generateUniqueEmployeeId(request.role());
        String username          = generateUniqueUsername(request.fullName(), employeeId);
        String temporaryPassword = TemporaryPasswordGenerator.generate();
        String passwordHash      = passwordEncoder.encode(temporaryPassword);

        User newUser = buildNewUser(request, employeeId, username, passwordHash, callerId);
        User saved   = userRepository.save(newUser);

        auditLogService.record(
                callerId,
                AuditModule.STAFF,
                AuditActionType.USER_CREATED,
                "User",
                saved.getEmployeeId(),
                null,
                Map.of(
                        "employeeId", saved.getEmployeeId(),
                        "username", saved.getUsername(),
                        "fullName", saved.getFullName(),
                        "role", saved.getRole().name(),
                        "accountStatus", saved.getAccountStatus().name()
                )
        );

        return toResponse(saved, temporaryPassword);
    }

    /**
     * Resets the password of a target employee under the caller's authority.
     *
     * <p>A new cryptographically random temporary password is generated, hashed, and stored.
     * The target's {@code mustChangePassword} flag is set to {@code true}, all active refresh
     * tokens are revoked so the user must re-authenticate, and the one-time plain-text password
     * is returned to the caller.
     *
     * @param callerId     the {@code userId} of the authenticated caller (OWNER or MANAGER)
     * @param callerRole   the {@code role} of the authenticated caller
     * @param targetUserId the {@code userId} of the employee whose password is to be reset
     * @return a response containing the target's userId, {@code mustChangePassword = true},
     *         and the one-time temporary password
     * @throws ApiException 404 if the target user does not exist
     * @throws ApiException 403 if the caller is not permitted to reset the target's password
     */
    @Transactional
    public ResetPasswordResponse resetPassword(Long callerId, Role callerRole, Long targetUserId) {
        User targetUser = findUserById(targetUserId);
        ensureNotDeleted(targetUser, "reset the password of");

        validateManagementPermission(callerRole, targetUser.getRole(), "reset the password of");

        String temporaryPassword = TemporaryPasswordGenerator.generate();
        String passwordHash      = passwordEncoder.encode(temporaryPassword);

        boolean previousMustChange = targetUser.isMustChangePassword();
        applyPasswordReset(targetUser, passwordHash, callerId);
        userRepository.save(targetUser);

        refreshTokenService.revokeAllForUser(targetUserId);
        auditLogService.record(
                callerId,
                AuditModule.IDENTITY,
                AuditActionType.PASSWORD_RESET,
                "User",
                targetUser.getEmployeeId(),
                Map.of("mustChangePassword", previousMustChange),
                Map.of("mustChangePassword", true)
        );

        return new ResetPasswordResponse(targetUserId, true, temporaryPassword);
    }

    /**
     * Soft-deletes a target user account under the caller's authority.
     *
     * <p>No row is physically removed. Instead:
     * <ul>
     *   <li>{@link AccountStatus} is set to {@code DELETED}.</li>
     *   <li>{@code deletedAt} and {@code deletedBy} are recorded.</li>
     *   <li>All active refresh tokens are revoked immediately.</li>
     * </ul>
     *
     * @param callerId     the {@code userId} of the authenticated caller
     * @param callerRole   the {@code role} of the authenticated caller
     * @param targetUserId the {@code userId} of the account to soft-delete
     * @throws ApiException 404 if no user with that id exists
     * @throws ApiException 403 if the caller is not permitted to delete this role
     * @throws ApiException 409 if the target account is already DELETED
     */
    @Transactional
    public void softDeleteUser(Long callerId, Role callerRole, Long targetUserId) {
        User targetUser = findUserById(targetUserId);

        validateManagementPermission(callerRole, targetUser.getRole(), "delete");

        if (targetUser.getAccountStatus() == AccountStatus.DELETED) {
            throw ApiException.conflict(
                    "ALREADY_DELETED",
                    "User account with id " + targetUserId + " is already deleted."
            );
        }

        AccountStatus previousStatus = targetUser.getAccountStatus();
        applyStatusChange(targetUser, AccountStatus.DELETED, callerId);
        userRepository.save(targetUser);

        refreshTokenService.revokeAllForUser(targetUserId);
        auditLogService.record(
                callerId,
                AuditModule.STAFF,
                AuditActionType.USER_SOFT_DELETED,
                "User",
                targetUser.getEmployeeId(),
                Map.of("accountStatus", previousStatus.name()),
                Map.of("accountStatus", AccountStatus.DELETED.name())
        );
    }

    /**
     * Changes the account status of a target user under the caller's authority.
     *
     * <p>Allowed transitions:
     * <pre>
     *   ACTIVE      → DEACTIVATED, DELETED
     *   DEACTIVATED → ACTIVE, DELETED
     *   DELETED     → (none — terminal state; use soft-delete endpoint instead)
     * </pre>
     *
     * <p>Refresh tokens are revoked whenever the new status prevents authentication
     * (i.e. the target is {@code DEACTIVATED} or {@code DELETED}).
     *
     * @param callerId     the {@code userId} of the authenticated caller
     * @param callerRole   the {@code role} of the authenticated caller
     * @param targetUserId the {@code userId} of the account whose status to change
     * @param request      the desired target status
     * @return a response confirming the new status
     * @throws ApiException 404 if no user with that id exists
     * @throws ApiException 403 if the caller is not permitted to manage this role
     * @throws ApiException 409 if the transition is not permitted
     */
    @Transactional
    public ChangeAccountStatusResponse changeAccountStatus(
            Long                       callerId,
            Role                       callerRole,
            Long                       targetUserId,
            ChangeAccountStatusRequest request
    ) {
        User targetUser    = findUserById(targetUserId);
        AccountStatus newStatus = request.accountStatus();

        AccountStatus previousStatus = targetUser.getAccountStatus();
        validateManagementPermission(callerRole, targetUser.getRole(), "change the status of");
        validateStatusTransition(previousStatus, newStatus, targetUserId);

        applyStatusChange(targetUser, newStatus, callerId);
        userRepository.save(targetUser);

        if (!newStatus.canAuthenticate()) {
            refreshTokenService.revokeAllForUser(targetUserId);
        }

        AuditActionType actionType = resolveStatusAuditAction(previousStatus, newStatus);
        auditLogService.record(
                callerId,
                AuditModule.STAFF,
                actionType,
                "User",
                targetUser.getEmployeeId(),
                Map.of("accountStatus", previousStatus.name()),
                Map.of("accountStatus", newStatus.name())
        );

        return new ChangeAccountStatusResponse(targetUserId, newStatus);
    }

    /**
     * Lists staff accounts visible to the caller with pagination, filtering, search, and sorting.
     *
     * <p>Visibility follows the management hierarchy:
     * <ul>
     *   <li>OWNER sees MANAGER accounts only.</li>
     *   <li>MANAGER sees CASHIER and STOREKEEPER accounts only.</li>
     * </ul>
     *
     * @param callerRole   the {@code role} of the authenticated caller
     * @param page         zero-based page index (must be &ge; 0)
     * @param size         page size (1..100)
     * @param search       optional case-insensitive match against {@code fullName}, {@code username}, or {@code employeeId}
     * @param roleFilter   optional role filter
     * @param statusFilter optional account status filter
     * @param sortBy       optional sortable field name (defaults to {@code createdAt})
     * @param direction    optional sort direction ({@code asc} or {@code desc}, defaults to {@code desc})
     * @return paginated visible staff profiles plus aggregated summary counts across the caller's visible scope
     * @throws ApiException 400 if pagination or sort parameters are invalid
     * @throws ApiException 403 if the caller's role is not permitted to view staff accounts
     */
    @Transactional(readOnly = true)
    public UserListResponse listUsers(
            Role          callerRole,
            int           page,
            int           size,
            String        search,
            Role          roleFilter,
            AccountStatus statusFilter,
            String        sortBy,
            String        direction
    ) {
        return listUsers(callerRole, page, size, search, roleFilter, statusFilter, false, sortBy, direction);
    }

    @Transactional(readOnly = true)
    public UserListResponse listUsers(
            Role          callerRole,
            int           page,
            int           size,
            String        search,
            Role          roleFilter,
            AccountStatus statusFilter,
            boolean       includeDeleted,
            String        sortBy,
            String        direction
    ) {
        Set<Role> visibleRoles = resolveVisibleRoles(callerRole);
        validatePagination(page, size);

        String         sortField     = resolveSortField(sortBy);
        Sort.Direction sortDirection = resolveSortDirection(direction);
        UserListSummary summary      = summarizeVisibleUsers(visibleRoles);

        if (roleFilter != null && !visibleRoles.contains(roleFilter)) {
            return new UserListResponse(List.of(), page, size, 0L, 0, summary);
        }

        Set<Role> targetRoles = roleFilter != null ? Set.of(roleFilter) : visibleRoles;
        Pageable pageable = PageRequest.of(
                page,
                size,
                Sort.by(sortDirection, sortField).and(Sort.by(Sort.Direction.ASC, "userId"))
        );

        Specification<User> spec = buildUserListSpecification(targetRoles, statusFilter, includeDeleted, search);
        Page<UserProfileResponse> resultPage = userRepository.findAll(spec, pageable)
                .map(UserProfileResponse::from);

        return new UserListResponse(
                resultPage.getContent(),
                resultPage.getNumber(),
                resultPage.getSize(),
                resultPage.getTotalElements(),
                resultPage.getTotalPages(),
                summary
        );
    }

    /**
     * Retrieves the full profile of a target user under the caller's authority.
     *
     * <p>The database lookup is intentionally not cached so authorization is evaluated
     * for every request and the returned profile cannot become stale after password changes.
     *
     * <p>Hierarchy rules (same as all management operations):
     * <ul>
     *   <li>OWNER may view MANAGER profiles.</li>
     *   <li>MANAGER may view CASHIER and STOREKEEPER profiles.</li>
     * </ul>
     *
     * @param callerRole   the {@code role} of the authenticated caller
     * @param targetUserId the {@code userId} of the user to retrieve
     * @return the full user profile including audit timestamps
     * @throws ApiException 404 if no user with that id exists
     * @throws ApiException 403 if the caller is not permitted to view this role
     */
    @Transactional(readOnly = true)
    public UserProfileResponse getUserById(Role callerRole, Long targetUserId) {
        User targetUser = findUserById(targetUserId);

        validateManagementPermission(callerRole, targetUser.getRole(), "view");

        return UserProfileResponse.from(targetUser);
    }

    /**
     * Updates the editable fields of a target user under the caller's authority.
     *
     * <p>Only {@code fullName} and {@code role} may be changed.
     * The following fields are immutable and silently ignored:
     * {@code userId}, {@code username}, {@code passwordHash}, {@code createdAt}, {@code createdBy}.
     * When the role changes, the employee ID is regenerated to keep its prefix consistent.
     *
     * <p>The server automatically stamps {@code updatedAt} and {@code updatedBy}.
     *
     * @param callerId     the {@code userId} of the authenticated caller
     * @param callerRole   the {@code role} of the authenticated caller
     * @param targetUserId the {@code userId} of the user to update
     * @param request      the update payload ({@code fullName} and/or {@code role})
     * @return the updated full user profile
     * @throws ApiException 404 if no user with that id exists
     * @throws ApiException 403 if the caller is not permitted to manage this role
     */
    @Transactional
    public UserProfileResponse updateUser(
            Long              callerId,
            Role              callerRole,
            Long              targetUserId,
            UpdateUserRequest request
    ) {
        User targetUser = findUserById(targetUserId);
        ensureNotDeleted(targetUser, "update");

        validateManagementPermission(callerRole, targetUser.getRole(), "update");
        validateManagementPermission(callerRole, request.role(), "assign the role of");

        Map<String, Object> oldValues = Map.of(
                "fullName", targetUser.getFullName(),
                "role", targetUser.getRole().name(),
                "employeeId", targetUser.getEmployeeId()
        );
        String newEmployeeId = targetUser.getEmployeeId();
        if (targetUser.getRole() != request.role()) {
            lockEmployeeIdAllocation();
            newEmployeeId = generateUniqueEmployeeId(request.role());
        }
        applyUserUpdate(targetUser, request, newEmployeeId, callerId);
        User saved = userRepository.save(targetUser);

        auditLogService.record(
                callerId,
                AuditModule.STAFF,
                AuditActionType.USER_UPDATED,
                "User",
                saved.getEmployeeId(),
                oldValues,
                Map.of(
                        "fullName", saved.getFullName(),
                        "role", saved.getRole().name(),
                        "employeeId", saved.getEmployeeId()
                )
        );

        return UserProfileResponse.from(saved);
    }

    private static AuditActionType resolveStatusAuditAction(AccountStatus previousStatus, AccountStatus newStatus) {
        return switch (newStatus) {
            case DEACTIVATED -> AuditActionType.USER_DEACTIVATED;
            case DELETED     -> AuditActionType.USER_SOFT_DELETED;
            case ACTIVE      -> previousStatus == AccountStatus.DEACTIVATED
                    ? AuditActionType.USER_REACTIVATED
                    : AuditActionType.USER_ACTIVATED;
        };
    }

    // -------------------------------------------------------------------------
    // Authorization
    // -------------------------------------------------------------------------

    /**
     * Unified hierarchy guard used by every management operation.
     *
     * <p>OWNER may manage MANAGER accounts; MANAGER may manage CASHIER and STOREKEEPER accounts.
     *
     * @param callerRole the authenticated caller's role
     * @param targetRole the target user's role
     * @param action     a human-readable verb for the error message (e.g. "create", "delete")
     * @throws ApiException 403 if the caller's role is not permitted to perform {@code action} on {@code targetRole}
     */
    private Set<Role> manageableRolesFor(Role callerRole) {
        return switch (callerRole) {
            case OWNER   -> ROLES_MANAGEABLE_BY_OWNER;
            case MANAGER -> ROLES_MANAGEABLE_BY_MANAGER;
            default      -> Set.of();
        };
    }

    private Set<Role> resolveVisibleRoles(Role callerRole) {
        Set<Role> visibleRoles = manageableRolesFor(callerRole);
        if (visibleRoles.isEmpty()) {
            throw ApiException.forbidden(
                    "ACTION_NOT_PERMITTED",
                    callerRole.name() + " is not permitted to list staff accounts."
            );
        }
        return visibleRoles;
    }

    private void validateManagementPermission(Role callerRole, Role targetRole, String action) {
        if (!manageableRolesFor(callerRole).contains(targetRole)) {
            throw ApiException.forbidden(
                    "ACTION_NOT_PERMITTED",
                    callerRole.name() + " is not permitted to " + action + " "
                            + (targetRole == Role.OWNER ? "an " : "a ") + targetRole.name() + " account."
            );
        }
    }

    private void validatePagination(int page, int size) {
        if (page < 0) {
            throw ApiException.badRequest("INVALID_PAGE", "Page index must be zero or greater.");
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw ApiException.badRequest(
                    "INVALID_PAGE_SIZE",
                    "Page size must be between 1 and " + MAX_PAGE_SIZE + "."
            );
        }
    }

    private String resolveSortField(String sortBy) {
        if (sortBy == null || sortBy.isBlank()) {
            return DEFAULT_SORT_FIELD;
        }
        String trimmed = sortBy.trim();
        if (!ALLOWED_SORT_FIELDS.contains(trimmed)) {
            throw ApiException.badRequest("INVALID_SORT_FIELD", "Unsupported sort field: " + trimmed + ".");
        }
        return trimmed;
    }

    private Sort.Direction resolveSortDirection(String direction) {
        if (direction == null || direction.isBlank()) {
            return Sort.Direction.DESC;
        }
        return switch (direction.trim().toUpperCase(Locale.ROOT)) {
            case "ASC"  -> Sort.Direction.ASC;
            case "DESC" -> Sort.Direction.DESC;
            default     -> throw ApiException.badRequest(
                    "INVALID_SORT_DIRECTION",
                    "Sort direction must be 'asc' or 'desc'."
            );
        };
    }

    private UserListSummary summarizeVisibleUsers(Set<Role> visibleRoles) {
        UserListSummary summary = userRepository.summarizeByRoles(visibleRoles);
        return summary != null ? summary : new UserListSummary(0L, 0L, 0L, 0L);
    }

    private Specification<User> buildUserListSpecification(
            Set<Role>     targetRoles,
            AccountStatus statusFilter,
            boolean       includeDeleted,
            String        search
    ) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            predicates.add(root.get("role").in(targetRoles));

            if (statusFilter != null) {
                predicates.add(cb.equal(root.get("accountStatus"), statusFilter));
            } else if (!includeDeleted) {
                predicates.add(cb.notEqual(root.get("accountStatus"), AccountStatus.DELETED));
            }

            if (search != null && !search.isBlank()) {
                String pattern = "%" + escapeLikePattern(search.trim().toLowerCase(Locale.ROOT)) + "%";
                predicates.add(cb.or(
                        cb.like(cb.lower(root.get("fullName")), pattern, '\\'),
                        cb.like(cb.lower(root.get("username")), pattern, '\\'),
                        cb.like(cb.lower(root.get("employeeId")), pattern, '\\')
                ));
            }

            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private String escapeLikePattern(String value) {
        return value.replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
    }

    /**
     * Validates that transitioning from {@code current} to {@code target} status is allowed.
     *
     * @throws ApiException 409 if the transition is not in {@link #ALLOWED_TRANSITIONS}
     */
    private void validateStatusTransition(AccountStatus current, AccountStatus target, Long userId) {
        Set<AccountStatus> permitted = ALLOWED_TRANSITIONS.getOrDefault(current, Set.of());

        if (!permitted.contains(target)) {
            throw ApiException.conflict(
                    "INVALID_STATUS_TRANSITION",
                    "Cannot transition account " + userId + " from " + current + " to " + target + "."
            );
        }
    }

    // -------------------------------------------------------------------------
    // Employee ID generation
    // -------------------------------------------------------------------------

    /**
     * Locks one stable OWNER row so concurrent staff creation and role changes serialize
     * the count/check/insert sequence. The initial OWNER account must exist before staff
     * management can be used.
     */
    private void lockEmployeeIdAllocation() {
        userRepository.findFirstByRoleOrderByUserIdAsc(Role.OWNER)
                .orElseThrow(() -> ApiException.conflict(
                        "OWNER_NOT_INITIALIZED", "The initial OWNER account must exist before staff can be managed."));
    }

    /**
     * Generates a unique employee ID in the form {@code PREFIX-NNNNN}.
     *
     * <p>The numeric part is seeded from the current count of users with the same role,
     * then incremented in a loop until a genuinely unused ID is found.
     */
    private String generateUniqueEmployeeId(Role role) {
        String prefix     = resolveEmployeeIdPrefix(role);
        long   nextNumber = userRepository.countByRole(role) + 1;

        String candidateId;
        do {
            candidateId = buildEmployeeId(prefix, nextNumber);
            nextNumber++;
        } while (userRepository.existsByEmployeeId(candidateId));

        return candidateId;
    }

    /**
     * Returns the three-letter prefix used for a role's employee IDs.
     */
    private String resolveEmployeeIdPrefix(Role role) {
        return switch (role) {
            case MANAGER     -> "MGR";
            case CASHIER     -> "CSH";
            case STOREKEEPER -> "STK";
            default          -> throw ApiException.badRequest(
                    "UNSUPPORTED_ROLE",
                    "Employee ID cannot be generated for role: " + role.name()
            );
        };
    }

    /**
     * Formats a prefix and sequential number into an employee ID string.
     * Example: {@code buildEmployeeId("MGR", 2)} → {@code "MGR-00002"}.
     */
    private String buildEmployeeId(String prefix, long number) {
        return prefix + "-" + String.format(Locale.ROOT, "%05d", number);
    }

    // -------------------------------------------------------------------------
    // Username generation
    // -------------------------------------------------------------------------

    /**
     * Generates a unique initials-based username derived from the full name.
     *
     * <p>For example, {@code "zeyad khaled salama"} starts at {@code "zk001"}, incrementing
     * sequentially ({@code "zk002"}, {@code "zk003"}, …) whenever a slot is already taken.
     */
    private String generateUniqueUsername(String fullName, String employeeId) {
        String prefix    = UsernameGenerator.toBaseUsername(fullName, employeeId);
        int    sequence  = 1;
        String candidate = UsernameGenerator.formatUsername(prefix, sequence);

        while (userRepository.existsByUsername(candidate)) {
            candidate = UsernameGenerator.formatUsername(prefix, ++sequence);
        }

        return candidate;
    }

    // -------------------------------------------------------------------------
    // Entity construction
    // -------------------------------------------------------------------------

    /**
     * Builds a new {@link User} entity ready for persistence.
     *
     * <p>{@code mustChangePassword} is always {@code true} so the forced-password-change
     * filter blocks all endpoints until the employee sets a personal password.
     */
    private User buildNewUser(
            CreateUserRequest request,
            String            employeeId,
            String            username,
            String            passwordHash,
            Long              creatorId
    ) {
        return User.builder()
                .employeeId(employeeId)
                .username(username)
                .fullName(request.fullName().trim())
                .passwordHash(passwordHash)
                .role(request.role())
                .accountStatus(AccountStatus.ACTIVE)
                .mustChangePassword(true)
                .createdBy(creatorId)
                .createdAt(Instant.now())
                .build();
    }

    // -------------------------------------------------------------------------
    // Password reset helpers
    // -------------------------------------------------------------------------

    /** Rejects actions that should not be allowed on terminal DELETED accounts. */
    private void ensureNotDeleted(User user, String action) {
        if (user.getAccountStatus() == AccountStatus.DELETED) {
            throw ApiException.conflict("ACCOUNT_DELETED", "A deleted account cannot be used to " + action + ".");
        }
    }

    /**
     * Fetches any user by their primary key, regardless of their account status.
     *
     * @throws ApiException 404 if no user with that id exists
     */
    private User findUserById(Long userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound(
                        "USER_NOT_FOUND",
                        "No user found with id " + userId + "."
                ));
    }

    /**
     * Applies the new hashed password and audit fields to the target user entity.
     *
     * <p>{@code mustChangePassword} is forced to {@code true} so the forced-password-change
     * filter blocks all endpoints until the employee sets a personal password.
     */
    private void applyPasswordReset(User targetUser, String passwordHash, Long resetById) {
        targetUser.setPasswordHash(passwordHash);
        targetUser.setMustChangePassword(true);
        targetUser.setFailedLoginAttempts(0);
        targetUser.setLockoutUntil(null);
        targetUser.setUpdatedAt(Instant.now());
        targetUser.setUpdatedBy(resetById);
    }

    /**
     * Applies editable field changes to the user entity.
     *
     * <p>Updates {@code fullName}, {@code role}, and the role-prefixed employee ID.
     * Other identity and security fields remain untouched.
     */
    private void applyUserUpdate(User targetUser, UpdateUserRequest request,
                                 String employeeId, Long updatedById) {
        targetUser.setFullName(request.fullName().trim());
        targetUser.setRole(request.role());
        targetUser.setEmployeeId(employeeId);
        targetUser.setUpdatedAt(Instant.now());
        targetUser.setUpdatedBy(updatedById);
    }

    /**
     * Applies a status change to the user entity.
     *
     * <p>When the new status is {@code DELETED}, also stamps {@code deletedAt} and {@code deletedBy}
     * in addition to the standard {@code updatedAt}/{@code updatedBy} audit fields.
     */
    private void applyStatusChange(User targetUser, AccountStatus newStatus, Long changedById) {
        Instant now = Instant.now();
        targetUser.setAccountStatus(newStatus);
        if (newStatus == AccountStatus.ACTIVE) {
            targetUser.setFailedLoginAttempts(0);
            targetUser.setLockoutUntil(null);
        }
        targetUser.setUpdatedAt(now);
        targetUser.setUpdatedBy(changedById);

        if (newStatus == AccountStatus.DELETED) {
            targetUser.setDeletedAt(now);
            targetUser.setDeletedBy(changedById);
        }
    }

    // -------------------------------------------------------------------------
    // Response mapping
    // -------------------------------------------------------------------------

    /**
     * Maps a persisted {@link User} and its one-time plain-text password to the creation response.
     */
    private CreateUserResponse toResponse(User user, String temporaryPassword) {
        return new CreateUserResponse(
                user.getUserId(),
                user.getEmployeeId(),
                user.getUsername(),
                user.getFullName(),
                user.getRole(),
                temporaryPassword,
                user.isMustChangePassword()
        );
    }
}
