package com.mo2na.repositories;

import com.mo2na.model.Role;
import com.mo2na.model.User;
import com.mo2na.payload.UserListSummary;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import jakarta.persistence.LockModeType;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long>, JpaSpecificationExecutor<User> {

    /** Serializes login attempts for the same account (including lockout-counter updates). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.username = :username and u.employeeId = :employeeId")
    Optional<User> findByUsernameAndEmployeeId(@Param("username") String username,
                                               @Param("employeeId") String employeeId);

    /** Stable lock anchor that serializes generated employee-ID allocation across roles. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<User> findFirstByRoleOrderByUserIdAsc(Role role);

    /** Pessimistic row lock used while changing a password and its lockout counters. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from User u where u.userId = :userId")
    Optional<User> findByIdForUpdate(@Param("userId") Long userId);

    boolean existsByRole(Role role);

    boolean existsByUsername(String username);

    boolean existsByEmployeeId(String employeeId);

    Optional<User> findByEmployeeId(String employeeId);

    @Query("""
            select u.userId
            from User u
            where lower(u.employeeId) like :pattern escape '\\'
               or lower(u.fullName) like :pattern escape '\\'
               or lower(u.username) like :pattern escape '\\'
            """)
    List<Long> findIdsMatchingSearch(@Param("pattern") String pattern);

    /**
     * Counts all users with the given role.
     * Used to compute the next sequential suffix for auto-generated employee IDs.
     */
    long countByRole(Role role);

    /**
     * Aggregates active, deactivated, pending-password-change, and soft-deleted counts
     * in one query for all accounts within the caller's visible role scope.
     */
    @Query("""
            select new com.mo2na.payload.UserListSummary(
                coalesce(sum(case when u.accountStatus = com.mo2na.model.AccountStatus.ACTIVE then 1L else 0L end), 0L),
                coalesce(sum(case when u.accountStatus = com.mo2na.model.AccountStatus.DEACTIVATED then 1L else 0L end), 0L),
                coalesce(sum(case when u.mustChangePassword = true and u.accountStatus <> com.mo2na.model.AccountStatus.DELETED then 1L else 0L end), 0L),
                coalesce(sum(case when u.accountStatus = com.mo2na.model.AccountStatus.DELETED then 1L else 0L end), 0L)
            )
            from User u
            where u.role in :roles
            """)
    UserListSummary summarizeByRoles(@Param("roles") Collection<Role> roles);
}
