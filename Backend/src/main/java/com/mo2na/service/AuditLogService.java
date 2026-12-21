package com.mo2na.service;

import com.mo2na.exceptions.ApiException;
import com.mo2na.model.AuditActionType;
import com.mo2na.model.AuditLog;
import com.mo2na.model.AuditModule;
import com.mo2na.model.Role;
import com.mo2na.model.User;
import com.mo2na.payload.AuditLogListResponse;
import com.mo2na.payload.AuditLogResponse;
import com.mo2na.repositories.AuditLogRepository;
import com.mo2na.repositories.UserRepository;
import com.mo2na.security.CustomUserDetails;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Reusable audit logging service (FR-175–177, FR-194, WF-018).
 * Writes participate in the caller's transaction so rolled-back business operations leave no audit records.
 */
@Service
@RequiredArgsConstructor
public class AuditLogService {

    private static final int MAX_PAGE_SIZE = 100;
    private static final String USER_ENTITY_NAME_LOWER = "user";

    private static final Set<String> SENSITIVE_KEYS = Set.of(
            "password",
            "passwordhash",
            "temporarypassword",
            "newpassword",
            "currentpassword",
            "confirmpassword",
            "accesstoken",
            "refreshtoken",
            "token",
            "secret",
            "signingkey",
            "credentials"
    );

    private final AuditLogRepository auditLogRepository;
    private final UserRepository userRepository;

    /**
     * Records an audit event attributing performedBy from the authenticated server security context (or null if none).
     */
    @Transactional(propagation = Propagation.REQUIRED)
    public AuditLog record(
            AuditModule module,
            AuditActionType action,
            String affectedEntityName,
            String affectedEntityId,
            Map<String, Object> oldValues,
            Map<String, Object> newValues
    ) {
        return record(
                resolveAuthenticatedUserId(),
                module,
                action,
                affectedEntityName,
                affectedEntityId,
                oldValues,
                newValues
        );
    }

    /**
     * Records an audit event with an explicit actor UserID (pass null for system-generated events).
     */
    @Transactional(propagation = Propagation.REQUIRED)
    public AuditLog record(
            Long performedBy,
            AuditModule module,
            AuditActionType action,
            String affectedEntityName,
            String affectedEntityId,
            Map<String, Object> oldValues,
            Map<String, Object> newValues
    ) {
        if (module == null || action == null) {
            throw new IllegalArgumentException("Audit module and action are required.");
        }
        if (affectedEntityName == null || affectedEntityName.isBlank()
                || affectedEntityId == null || affectedEntityId.isBlank()) {
            throw new IllegalArgumentException("Affected entity name and ID are required.");
        }

        AuditLog entry = AuditLog.builder()
                .performedBy(performedBy)
                .moduleName(module.name())
                .actionType(action.name())
                .affectedEntityName(affectedEntityName)
                .affectedEntityId(affectedEntityId)
                .oldValues(sanitizeSnapshot(oldValues))
                .newValues(sanitizeSnapshot(newValues))
                .performedAt(Instant.now())
                .build();

        return auditLogRepository.save(entry);
    }

    @Transactional(readOnly = true)
    public AuditLogListResponse listAuditLogs(
            int page,
            int size,
            String performedByEmployeeId,
            String moduleName,
            String actionType,
            String affectedEntityName,
            String affectedEntityId,
            Instant from,
            Instant to
    ) {
        return listAuditLogs(
                page, size, performedByEmployeeId, moduleName, actionType,
                affectedEntityName, affectedEntityId, from, to, null
        );
    }

    @Transactional(readOnly = true)
    public AuditLogListResponse listAuditLogs(
            int page,
            int size,
            String performedByEmployeeId,
            String moduleName,
            String actionType,
            String affectedEntityName,
            String affectedEntityId,
            Instant from,
            Instant to,
            String search
    ) {
        if (page < 0) {
            throw ApiException.badRequest("INVALID_REQUEST", "Page index must be zero or greater.");
        }
        if (size < 1 || size > MAX_PAGE_SIZE) {
            throw ApiException.badRequest("INVALID_REQUEST", "Page size must be between 1 and " + MAX_PAGE_SIZE + ".");
        }
        if (from != null && to != null && from.isAfter(to)) {
            throw ApiException.badRequest("INVALID_DATE_RANGE", "'from' must be earlier than or equal to 'to'.");
        }

        Long performedByUserId = null;
        if (hasText(performedByEmployeeId)) {
            User actor = userRepository.findByEmployeeId(performedByEmployeeId.trim()).orElse(null);
            if (actor == null) {
                return new AuditLogListResponse(List.of(), page, size, 0L, 0);
            }
            performedByUserId = actor.getUserId();
        }

        List<Long> searchActorIds = List.of();
        String searchPattern = null;
        String searchActionPattern = null;
        boolean matchSystemActor = false;
        if (hasText(search)) {
            String normalizedSearch = search.trim().toLowerCase(Locale.ROOT);
            searchPattern = "%" + escapeLikePattern(normalizedSearch) + "%";
            String normalizedAction = normalizedSearch.replaceAll("\\s+", "_");
            searchActionPattern = "%" + escapeLikePattern(normalizedAction) + "%";
            searchActorIds = userRepository.findIdsMatchingSearch(searchPattern);
            matchSystemActor = "system".contains(normalizedSearch);
        }

        Role viewerRole = resolveAuthenticatedRole();
        Specification<AuditLog> spec = buildFilterSpecification(
                performedByUserId, moduleName, actionType, affectedEntityName, affectedEntityId,
                from, to, searchPattern, searchActionPattern, searchActorIds, matchSystemActor
        ).and(visibleToRole(viewerRole));
        Sort sort = Sort.by(Sort.Order.desc("performedAt"), Sort.Order.desc("auditLogId"));
        Pageable pageable = PageRequest.of(page, size, sort);

        Page<AuditLog> result = auditLogRepository.findAll(spec, pageable);
        Map<Long, String> employeeIdsByUserId = resolveEmployeeIds(result.getContent());
        List<AuditLogResponse> items = result.getContent().stream()
                .map(log -> toResponse(log, employeeIdsByUserId))
                .toList();

        return new AuditLogListResponse(
                items,
                result.getNumber(),
                result.getSize(),
                result.getTotalElements(),
                result.getTotalPages()
        );
    }

    @Transactional(readOnly = true)
    public AuditLogResponse getAuditLogById(Long auditLogId) {
        Role viewerRole = resolveAuthenticatedRole();
        Specification<AuditLog> spec = byAuditLogId(auditLogId).and(visibleToRole(viewerRole));
        AuditLog log = auditLogRepository.findOne(spec)
                .orElseThrow(() -> ApiException.notFound("AUDIT_LOG_NOT_FOUND", "Audit log record not found."));
        Map<Long, String> employeeIdsByUserId = resolveEmployeeIds(List.of(log));
        return toResponse(log, employeeIdsByUserId);
    }

    /**
     * Shared read-visibility predicate enforced across all audit log read paths.
     * <ul>
     *   <li>{@link Role#OWNER} viewers see all audit records without restriction.</li>
     *   <li>Non-owner viewers (e.g., {@link Role#MANAGER}) do not see records where an
     *       {@link Role#OWNER} modified their own {@code User} account (matched dynamically
     *       by {@code Role.OWNER} against either the owner's {@code employeeId} or numeric {@code userId}).</li>
     * </ul>
     */
    public static Specification<AuditLog> visibleToRole(Role viewerRole) {
        if (viewerRole == Role.OWNER) {
            return (root, query, cb) -> cb.conjunction();
        }
        return (root, query, cb) -> {
            Subquery<Long> ownerSelfSubquery = query.subquery(Long.class);
            Root<User> ownerRoot = ownerSelfSubquery.from(User.class);
            Expression<String> ownerUserIdText = cb.function(
                    "concat", String.class, ownerRoot.get("userId"), cb.literal("")
            );
            Expression<String> normalizedEntityId = cb.trim(root.get("affectedEntityId"));

            ownerSelfSubquery.select(ownerRoot.get("userId")).where(
                    cb.equal(ownerRoot.get("userId"), root.get("performedBy")),
                    cb.equal(ownerRoot.get("role"), Role.OWNER),
                    cb.or(
                            cb.equal(cb.lower(normalizedEntityId), cb.lower(ownerRoot.get("employeeId"))),
                            cb.equal(normalizedEntityId, ownerUserIdText)
                    )
            );

            Predicate isOwnerSelfUserEvent = cb.and(
                    cb.isNotNull(root.get("performedBy")),
                    cb.equal(cb.lower(cb.trim(root.get("affectedEntityName"))), USER_ENTITY_NAME_LOWER),
                    cb.exists(ownerSelfSubquery)
            );
            return cb.not(isOwnerSelfUserEvent);
        };
    }

    private static Specification<AuditLog> byAuditLogId(Long auditLogId) {
        return (root, query, cb) -> cb.equal(root.get("auditLogId"), auditLogId);
    }

    private AuditLogResponse toResponse(AuditLog log, Map<Long, String> employeeIdsByUserId) {
        String performedByEmployeeId = log.getPerformedBy() == null
                ? null
                : employeeIdsByUserId.get(log.getPerformedBy());
        String resolvedEntityId = resolveAffectedEntityId(log, employeeIdsByUserId);
        return AuditLogResponse.from(log, performedByEmployeeId, resolvedEntityId);
    }

    private static String resolveAffectedEntityId(AuditLog log, Map<Long, String> employeeIdsByUserId) {
        Long numericUserId = parseNumericUserEntityId(log);
        if (numericUserId != null) {
            return employeeIdsByUserId.getOrDefault(numericUserId, log.getAffectedEntityId());
        }
        return log.getAffectedEntityId();
    }

    private static Long parseNumericUserEntityId(AuditLog log) {
        if (!"User".equals(log.getAffectedEntityName()) || log.getAffectedEntityId() == null) {
            return null;
        }
        String raw = log.getAffectedEntityId().trim();
        if (!raw.chars().allMatch(Character::isDigit) || raw.isEmpty()) {
            return null;
        }
        try {
            return Long.parseLong(raw);
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    private Map<Long, String> resolveEmployeeIds(List<AuditLog> logs) {
        Set<Long> userIds = logs.stream()
                .map(AuditLog::getPerformedBy)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        for (AuditLog log : logs) {
            Long numericEntityUserId = parseNumericUserEntityId(log);
            if (numericEntityUserId != null) {
                userIds.add(numericEntityUserId);
            }
        }
        if (userIds.isEmpty()) {
            return Map.of();
        }
        return userRepository.findAllById(userIds).stream()
                .collect(Collectors.toMap(User::getUserId, User::getEmployeeId));
    }

    private Specification<AuditLog> buildFilterSpecification(
            Long performedBy,
            String moduleName,
            String actionType,
            String affectedEntityName,
            String affectedEntityId,
            Instant from,
            Instant to,
            String searchPattern,
            String searchActionPattern,
            List<Long> searchActorIds,
            boolean matchSystemActor
    ) {
        return (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (performedBy != null) {
                predicates.add(cb.equal(root.get("performedBy"), performedBy));
            }
            if (hasText(moduleName)) {
                predicates.add(cb.equal(cb.upper(root.get("moduleName")), moduleName.trim().toUpperCase(Locale.ROOT)));
            }
            if (hasText(actionType)) {
                predicates.add(cb.equal(cb.upper(root.get("actionType")), actionType.trim().toUpperCase(Locale.ROOT)));
            }
            if (hasText(affectedEntityName)) {
                predicates.add(cb.equal(root.get("affectedEntityName"), affectedEntityName.trim()));
            }
            if (hasText(affectedEntityId)) {
                predicates.add(cb.equal(cb.upper(root.get("affectedEntityId")), affectedEntityId.trim().toUpperCase(Locale.ROOT)));
            }
            if (from != null) {
                predicates.add(cb.greaterThanOrEqualTo(root.get("performedAt"), from));
            }
            if (to != null) {
                predicates.add(cb.lessThanOrEqualTo(root.get("performedAt"), to));
            }
            if (searchPattern != null) {
                List<Predicate> searchPredicates = new ArrayList<>();
                searchPredicates.add(cb.like(cb.lower(root.get("moduleName")), searchPattern, '\\'));
                searchPredicates.add(cb.like(cb.lower(root.get("actionType")), searchPattern, '\\'));
                if (!searchPattern.equals(searchActionPattern)) {
                    searchPredicates.add(cb.like(cb.lower(root.get("actionType")), searchActionPattern, '\\'));
                }
                searchPredicates.add(cb.like(cb.lower(root.get("affectedEntityName")), searchPattern, '\\'));
                searchPredicates.add(cb.like(cb.lower(root.get("affectedEntityId")), searchPattern, '\\'));
                if (searchActorIds != null && !searchActorIds.isEmpty()) {
                    searchPredicates.add(root.get("performedBy").in(searchActorIds));
                }
                if (matchSystemActor) {
                    searchPredicates.add(cb.isNull(root.get("performedBy")));
                }
                predicates.add(cb.or(searchPredicates.toArray(Predicate[]::new)));
            }
            return cb.and(predicates.toArray(Predicate[]::new));
        };
    }

    private static String escapeLikePattern(String value) {
        return value.replace("\\", "\\\\")
                .replace("%", "\\%")
                .replace("_", "\\_");
    }

    private static Long resolveAuthenticatedUserId() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof CustomUserDetails principal) {
            return principal.getUserId();
        }
        return null;
    }

    private static Role resolveAuthenticatedRole() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null) {
            return null;
        }
        if (authentication.getPrincipal() instanceof CustomUserDetails principal) {
            return principal.getRole();
        }
        boolean hasOwnerAuthority = authentication.getAuthorities().stream()
                .anyMatch(authority -> "ROLE_OWNER".equals(authority.getAuthority()));
        return hasOwnerAuthority ? Role.OWNER : null;
    }

    private static Map<String, Object> sanitizeSnapshot(Map<String, Object> raw) {
        if (raw == null || raw.isEmpty()) {
            return null;
        }
        Map<String, Object> clean = new LinkedHashMap<>();
        for (Map.Entry<String, Object> entry : raw.entrySet()) {
            String key = entry.getKey();
            if (key == null || isSensitiveKey(key)) {
                continue;
            }
            Object value = entry.getValue();
            if (value instanceof Map<?, ?> nested) {
                @SuppressWarnings("unchecked")
                Map<String, Object> nestedMap = (Map<String, Object>) nested;
                clean.put(key, sanitizeSnapshot(nestedMap));
            } else {
                clean.put(key, value);
            }
        }
        return clean.isEmpty() ? null : clean;
    }

    private static boolean isSensitiveKey(String key) {
        String normalized = key.replace("_", "").replace("-", "").toLowerCase(Locale.ROOT);
        return SENSITIVE_KEYS.contains(normalized);
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
