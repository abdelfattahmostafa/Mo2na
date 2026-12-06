package com.mo2na.controller;

import com.mo2na.payload.ApiResponse;
import com.mo2na.payload.AuditLogListResponse;
import com.mo2na.payload.AuditLogResponse;
import com.mo2na.service.AuditLogService;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;

/**
 * Read-only REST API for inspecting immutable audit logs (FR-178–183, FR-194, WF-019).
 * Deliberately exposes no POST, PUT, PATCH, or DELETE endpoints.
 */
@RestController
@RequestMapping("/api/audit-logs")
@PreAuthorize("hasAnyRole('OWNER', 'MANAGER')")
@RequiredArgsConstructor
public class AuditLogController {

    private final AuditLogService auditLogService;

    @GetMapping
    public ResponseEntity<ApiResponse<AuditLogListResponse>> listAuditLogs(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size,
            @RequestParam(required = false) String performedBy,
            @RequestParam(required = false) String moduleName,
            @RequestParam(required = false) String actionType,
            @RequestParam(required = false) String affectedEntityName,
            @RequestParam(required = false) String affectedEntityId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(required = false) String search
    ) {
        return ResponseEntity.ok(ApiResponse.ok(
                auditLogService.listAuditLogs(
                        page, size, performedBy, moduleName, actionType,
                        affectedEntityName, affectedEntityId, from, to, search
                )
        ));
    }

    @GetMapping("/{auditLogId}")
    public ResponseEntity<ApiResponse<AuditLogResponse>> getAuditLogById(@PathVariable Long auditLogId) {
        return ResponseEntity.ok(ApiResponse.ok(auditLogService.getAuditLogById(auditLogId)));
    }
}
