package com.mo2na.repositories;

import com.mo2na.model.RefreshToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Optional;

public interface RefreshTokenRepository extends JpaRepository<RefreshToken, Long> {

    Optional<RefreshToken> findByTokenHash(String tokenHash);

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE RefreshToken r SET r.revoked = true, r.revokedAt = :now, r.version = r.version + 1 WHERE r.user.userId = :userId AND r.revoked = false")
    int revokeAllActiveByUserId(@Param("userId") Long userId, @Param("now") Instant now);

    /** Atomic compare-and-set: only one concurrent refresh can revoke an active token. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("UPDATE RefreshToken r SET r.revoked = true, r.revokedAt = :now, r.version = r.version + 1 WHERE r.id = :id AND r.revoked = false")
    int revokeIfActive(@Param("id") Long id, @Param("now") Instant now);

    /** Deletes expired tokens and revoked tokens older than the configured retention period. */
    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("DELETE FROM RefreshToken r WHERE r.expiresAt < :now OR (r.revoked = true AND r.revokedAt < :revokedBefore)")
    int deleteExpiredAndOldRevoked(@Param("now") Instant now, @Param("revokedBefore") Instant revokedBefore);
}
