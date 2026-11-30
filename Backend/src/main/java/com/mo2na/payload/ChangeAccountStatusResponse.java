package com.mo2na.payload;

import com.mo2na.model.AccountStatus;

/**
 * Response returned after a successful account-status change
 * ({@code PATCH /api/users/{userId}/status}).
 *
 * @param userId        the target user's database primary key
 * @param accountStatus the new account status that was applied
 */
public record ChangeAccountStatusResponse(
        Long          userId,
        AccountStatus accountStatus
) {
}
