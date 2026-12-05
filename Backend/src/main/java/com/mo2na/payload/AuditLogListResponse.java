package com.mo2na.payload;

import java.util.List;

/**
 * Paginated audit log list response matching the Audit Logs API Contract.
 */
public record AuditLogListResponse(
        List<AuditLogResponse> items,
        int page,
        int size,
        long totalElements,
        int totalPages
) {
}
