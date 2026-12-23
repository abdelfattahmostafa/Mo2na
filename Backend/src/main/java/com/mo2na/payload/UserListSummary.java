package com.mo2na.payload;

/**
 * Aggregated status counts across all staff accounts visible to the caller.
 *
 * @param active      count of visible accounts with status {@code ACTIVE}
 * @param deactivated count of visible accounts with status {@code DEACTIVATED}
 * @param pending     count of non-deleted visible accounts that still have {@code mustChangePassword = true}
 * @param deleted     count of visible accounts with status {@code DELETED}
 */
public record UserListSummary(
        long active,
        long deactivated,
        long pending,
        long deleted
) {
}
