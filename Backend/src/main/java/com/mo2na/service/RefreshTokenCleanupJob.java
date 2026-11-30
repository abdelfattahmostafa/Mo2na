package com.mo2na.service;

import com.mo2na.repositories.RefreshTokenRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

/** Periodically removes expired refresh tokens and old revoked-token records. */
@Slf4j
@Component
@RequiredArgsConstructor
public class RefreshTokenCleanupJob {

    private final RefreshTokenRepository refreshTokenRepository;

    @Value("${application.security.jwt.refresh-token-retention-days:30}")
    private long retentionDays;

    @Scheduled(cron = "${application.security.jwt.refresh-cleanup-cron:0 0 3 * * *}")
    @Transactional
    public void cleanUp() {
        Instant now = Instant.now();
        int deleted = refreshTokenRepository.deleteExpiredAndOldRevoked(
                now, now.minus(Math.max(1L, retentionDays), ChronoUnit.DAYS));
        if (deleted > 0) {
            log.info("Deleted {} expired or old revoked refresh-token records", deleted);
        }
    }
}
