package com.mo2na.payload;

import com.mo2na.model.AuditLog;

import java.time.Instant;
import java.util.Map;

/**
 * Read-only audit log representation exposing the actor's EmployeeID as performedBy.
 */
public record AuditLogResponse(
        Long auditLogId,
        String performedBy,
        String moduleName,
        String actionType,
        String affectedEntityName,
        String affectedEntityId,
        Map<String, Object> oldValues,
        Map<String, Object> newValues,
        Instant performedAt
) {
    public static AuditLogResponse from(AuditLog log, String performedByEmployeeId, String affectedEntityId) {
        return new AuditLogResponse(
                log.getAuditLogId(),
                performedByEmployeeId,
                log.getModuleName(),
                log.getActionType(),
                log.getAffectedEntityName(),
                affectedEntityId,
                log.getOldValues(),
                log.getNewValues(),
                log.getPerformedAt()
        );
    }
}
