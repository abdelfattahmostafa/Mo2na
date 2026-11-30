package com.mo2na.payload;

import com.mo2na.model.AccountStatus;
import jakarta.validation.constraints.NotNull;

/**
 * Request body for {@code PATCH /api/users/{userId}/status}.
 *
 * <p>The caller supplies the desired target {@link AccountStatus}.
 * Allowed transitions are validated in the service layer:
 * <ul>
 *   <li>{@code ACTIVE}      → {@code DEACTIVATED} or {@code DELETED}</li>
 *   <li>{@code DEACTIVATED} → {@code ACTIVE}      or {@code DELETED}</li>
 *   <li>{@code DELETED}     → (no transitions permitted)</li>
 * </ul>
 */
public record ChangeAccountStatusRequest(

        @NotNull(message = "accountStatus is required.")
        AccountStatus accountStatus
) {
}
