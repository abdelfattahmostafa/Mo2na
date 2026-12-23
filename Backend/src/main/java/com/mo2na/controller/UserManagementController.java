package com.mo2na.controller;

import com.mo2na.model.AccountStatus;
import com.mo2na.model.Role;
import com.mo2na.payload.ApiResponse;
import com.mo2na.payload.ChangeAccountStatusRequest;
import com.mo2na.payload.ChangeAccountStatusResponse;
import com.mo2na.payload.CreateUserRequest;
import com.mo2na.payload.CreateUserResponse;
import com.mo2na.payload.ResetPasswordResponse;
import com.mo2na.payload.UpdateUserRequest;
import com.mo2na.payload.UserListResponse;
import com.mo2na.payload.UserProfileResponse;
import com.mo2na.security.CustomUserDetails;
import com.mo2na.security.SecurityUtils;
import com.mo2na.service.UserManagementService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.CacheControl;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST endpoints for hierarchical staff management.
 *
 * <p>URL prefix: {@code /api/users}
 *
 * <p>Endpoint access is guarded at two levels:
 * <ol>
 *   <li><strong>SecurityConfig</strong> — only OWNER and MANAGER may reach {@code /api/users/**}.</li>
 *   <li><strong>UserManagementService</strong> — fine-grained hierarchy: OWNER → MANAGER only;
 *       MANAGER → CASHIER, STOREKEEPER only.</li>
 * </ol>
 */
@RestController
@RequestMapping("/api/users")
@RequiredArgsConstructor
public class UserManagementController {

    private final UserManagementService userManagementService;

    /**
     * Lists staff accounts visible to the authenticated caller.
     *
     * <p>Visibility is determined by the caller's role:
     * <ul>
     *   <li>OWNER receives MANAGER accounts only.</li>
     *   <li>MANAGER receives CASHIER and STOREKEEPER accounts only.</li>
     * </ul>
     *
     * @param page          zero-based page index (defaults to {@code 0})
     * @param size          page size in {@code 1..100} (defaults to {@code 20})
     * @param search        optional case-insensitive search term matching fullName, username, or employeeId
     * @param role          optional role filter
     * @param accountStatus optional status filter
     * @param sort          sortable field name (defaults to {@code createdAt})
     * @param direction     sort direction {@code asc} or {@code desc} (defaults to {@code desc})
     * @return {@code 200 OK} with paginated visible staff profiles and status summary counts
     */
    @GetMapping
    public ResponseEntity<ApiResponse<UserListResponse>> listUsers(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) Role role,
            @RequestParam(required = false) AccountStatus accountStatus,
            @RequestParam(defaultValue = "false") boolean includeDeleted,
            @RequestParam(defaultValue = "createdAt") String sort,
            @RequestParam(defaultValue = "desc") String direction
    ) {
        CustomUserDetails caller = SecurityUtils.getCurrentUser();
        UserListResponse response = userManagementService.listUsers(
                caller.getRole(),
                page,
                size,
                search,
                role,
                accountStatus,
                includeDeleted,
                sort,
                direction
        );
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    /**
     * Retrieves the full profile of a target user.
     *
     * <p>The caller writes the target's {@code userId} explicitly in the URL path
     * (e.g. {@code GET /api/users/125}). The server enforces the hierarchy:
     * OWNER may only retrieve MANAGER profiles; MANAGER may only retrieve
     * CASHIER and STOREKEEPER profiles.
     *
     * @param userId the primary key of the user to retrieve
     * @return {@code 200 OK} with the full user profile including audit timestamps
     */
    @GetMapping("/{userId}")
    public ResponseEntity<ApiResponse<UserProfileResponse>> getUser(
            @PathVariable Long userId
    ) {
        CustomUserDetails caller = SecurityUtils.getCurrentUser();
        UserProfileResponse response = userManagementService.getUserById(
                caller.getRole(),
                userId
        );
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    /**
     * Creates a new staff member.
     *
     * <p>The caller supplies only the new employee's {@code fullName} and target {@code role}.
     * The system auto-generates {@code username}, {@code employeeId}, and a {@code temporaryPassword}.
     *
     * <p>The temporary password appears <em>once</em> in the response body and is never stored
     * in plain text; the creator must relay it to the new employee through a secure channel.
     *
     * @param request the creation request (fullName + role)
     * @return {@code 201 Created} with the generated credentials
     */
    @PostMapping
    public ResponseEntity<ApiResponse<CreateUserResponse>> createUser(
            @Valid @RequestBody CreateUserRequest request
    ) {
        CustomUserDetails caller   = SecurityUtils.getCurrentUser();
        CreateUserResponse response = userManagementService.createUser(
                caller.getUserId(),
                caller.getRole(),
                request
        );
        return ResponseEntity.status(HttpStatus.CREATED)
                .cacheControl(CacheControl.noStore())
                .body(ApiResponse.ok(response));
    }

    /**
     * Resets the password of a target employee under the caller's authority.
     *
     * <p>Hierarchy rules (same as creation):
     * <ul>
     *   <li>OWNER may reset a MANAGER's password.</li>
     *   <li>MANAGER may reset a CASHIER's or STOREKEEPER's password.</li>
     * </ul>
     *
     * <p>A cryptographically secure temporary password is generated, its BCrypt hash is stored,
     * {@code mustChangePassword} is set to {@code true}, and all active refresh tokens for the
     * target are revoked — forcing a fresh login with the new temporary password.
     *
     * <p>The temporary password is returned <em>once</em> in the response and is irrecoverable
     * afterwards; the caller must relay it securely to the employee.
     *
     * @param userId the primary key of the employee whose password is being reset
     * @return {@code 200 OK} with the target's userId, mustChangePassword flag, and temporary password
     */
    @PostMapping("/{userId}/reset-password")
    public ResponseEntity<ApiResponse<ResetPasswordResponse>> resetPassword(
            @PathVariable Long userId
    ) {
        CustomUserDetails caller = SecurityUtils.getCurrentUser();
        ResetPasswordResponse response = userManagementService.resetPassword(
                caller.getUserId(),
                caller.getRole(),
                userId
        );
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(ApiResponse.ok(response));
    }

    /**
     * Soft-deletes a user account (sets status to DELETED, never removes the row).
     *
     * <p>Hierarchy rules:
     * <ul>
     *   <li>OWNER may soft-delete MANAGER accounts.</li>
     *   <li>MANAGER may soft-delete CASHIER and STOREKEEPER accounts.</li>
     * </ul>
     *
     * <p>All active refresh tokens for the target are revoked immediately.
     * Accounts already in DELETED state are rejected with {@code 409 Conflict}.
     *
     * @param userId the primary key of the account to soft-delete
     * @return {@code 204 No Content} on success
     */
    @DeleteMapping("/{userId}")
    public ResponseEntity<Void> softDeleteUser(@PathVariable Long userId) {
        CustomUserDetails caller = SecurityUtils.getCurrentUser();
        userManagementService.softDeleteUser(
                caller.getUserId(),
                caller.getRole(),
                userId
        );
        return ResponseEntity.noContent().build();
    }

    /**
     * Changes the account status of a target employee.
     *
     * <p>Allowed transitions (validated in the service layer):
     * <pre>
     *   ACTIVE      → DEACTIVATED, DELETED
     *   DEACTIVATED → ACTIVE,      DELETED
     *   DELETED     → (none — terminal state)
     * </pre>
     *
     * <p>Refresh tokens are revoked when the new status prevents authentication
     * (i.e. DEACTIVATED or DELETED).
     *
     * @param userId  the primary key of the account whose status to change
     * @param request the desired target status
     * @return {@code 200 OK} with the userId and the applied status
     */
    @PatchMapping("/{userId}/status")
    public ResponseEntity<ApiResponse<ChangeAccountStatusResponse>> changeAccountStatus(
            @PathVariable Long userId,
            @Valid @RequestBody ChangeAccountStatusRequest request
    ) {
        CustomUserDetails caller = SecurityUtils.getCurrentUser();
        ChangeAccountStatusResponse response = userManagementService.changeAccountStatus(
                caller.getUserId(),
                caller.getRole(),
                userId,
                request
        );
        return ResponseEntity.ok(ApiResponse.ok(response));
    }

    /**
     * Updates the editable fields of a target user ({@code fullName} and {@code role}).
     *
     * <p>Identity/security fields ({@code userId}, {@code username}, {@code passwordHash},
     * {@code createdAt}, {@code createdBy}) are immutable. If the role changes, the server
     * regenerates the role-prefixed {@code employeeId}. It also stamps {@code updatedAt}/{@code updatedBy}.
     *
     * @param userId  the primary key of the user to update
     * @param request the update payload
     * @return {@code 200 OK} with the updated full user profile
     */
    @PutMapping("/{userId}")
    public ResponseEntity<ApiResponse<UserProfileResponse>> updateUser(
            @PathVariable Long userId,
            @Valid @RequestBody UpdateUserRequest request
    ) {
        CustomUserDetails caller = SecurityUtils.getCurrentUser();
        UserProfileResponse response = userManagementService.updateUser(
                caller.getUserId(),
                caller.getRole(),
                userId,
                request
        );
        return ResponseEntity.ok(ApiResponse.ok(response));
    }
}
