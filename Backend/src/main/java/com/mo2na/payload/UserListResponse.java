package com.mo2na.payload;

import java.util.List;

/**
 * Paginated staff directory response returned by {@code GET /api/users}.
 *
 * @param items         page slice of visible user profiles
 * @param page          zero-based current page index
 * @param size          requested page size
 * @param totalElements total number of accounts matching the active filters
 * @param totalPages    total available pages
 * @param summary       status summary across all accounts in the caller's visible hierarchy scope
 */
public record UserListResponse(
        List<UserProfileResponse> items,
        int page,
        int size,
        long totalElements,
        int totalPages,
        UserListSummary summary
) {
}
