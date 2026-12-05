package com.mo2na.model;

/**
 * Controlled action identifiers for Sprint 1 AuditLog events.
 */
public enum AuditActionType {
    PASSWORD_CHANGED,
    PASSWORD_RESET,
    USER_CREATED,
    USER_UPDATED,
    USER_ACTIVATED,
    USER_DEACTIVATED,
    USER_REACTIVATED,
    USER_SOFT_DELETED
}
