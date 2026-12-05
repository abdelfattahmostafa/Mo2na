package com.mo2na.model;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.PrePersist;
import jakarta.persistence.PreRemove;
import jakarta.persistence.PreUpdate;
import jakarta.persistence.Table;
import lombok.AccessLevel;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import org.hibernate.annotations.Immutable;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.Map;

/**
 * Immutable audit log entity aligned with Logical ERD v4.2 (FR-175–177, FR-194).
 */
@Entity
@Immutable
@Table(
        name = "audit_logs",
        indexes = {
                @Index(name = "idx_audit_logs_performed_at", columnList = "performed_at"),
                @Index(name = "idx_audit_logs_performed_by", columnList = "performed_by"),
                @Index(name = "idx_audit_logs_module_action", columnList = "module_name, action_type")
        }
)
@Getter
@Builder
@NoArgsConstructor(access = AccessLevel.PROTECTED)
@AllArgsConstructor(access = AccessLevel.PRIVATE)
public class AuditLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "audit_log_id")
    private Long auditLogId;

    @Column(name = "performed_by", updatable = false)
    private Long performedBy;

    @Column(name = "module_name", nullable = false, updatable = false, length = 50)
    private String moduleName;

    @Column(name = "action_type", nullable = false, updatable = false, length = 80)
    private String actionType;

    @Column(name = "affected_entity_name", nullable = false, updatable = false, length = 80)
    private String affectedEntityName;

    @Column(name = "affected_entity_id", nullable = false, updatable = false, length = 64)
    private String affectedEntityId;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "old_values", updatable = false, columnDefinition = "jsonb")
    private Map<String, Object> oldValues;

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "new_values", updatable = false, columnDefinition = "jsonb")
    private Map<String, Object> newValues;

    @Column(name = "performed_at", nullable = false, updatable = false)
    private Instant performedAt;

    @PrePersist
    protected void onCreate() {
        if (this.performedAt == null) {
            this.performedAt = Instant.now();
        }
    }

    @PreUpdate
    protected void onUpdate() {
        throw new UnsupportedOperationException("AuditLog records are immutable and cannot be updated.");
    }

    @PreRemove
    protected void onRemove() {
        throw new UnsupportedOperationException("AuditLog records are immutable and cannot be deleted.");
    }
}
