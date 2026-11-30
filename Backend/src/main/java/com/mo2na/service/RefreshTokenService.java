package com.mo2na.service;

import com.mo2na.exceptions.ApiException;
import com.mo2na.model.RefreshToken;
import com.mo2na.model.User;
import com.mo2na.repositories.RefreshTokenRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;

/**
 * Manages cryptographically random refresh tokens stored as SHA-256 hashes.
 */
@Service
@RequiredArgsConstructor
public class RefreshTokenService {

    private static final SecureRandom SECURE_RANDOM = new SecureRandom();

    private final RefreshTokenRepository refreshTokenRepository;

    @Value("${application.security.jwt.refresh-expiration:2592000000}")
    private long refreshExpirationMs;

    @Value("${application.security.jwt.refresh-rotation:true}")
    private boolean rotationEnabled;

    public record RotationResult(User user, String refreshToken) {
    }

    @Transactional
    public String issueToken(User user) {
        byte[] randomBytes = new byte[48];
        SECURE_RANDOM.nextBytes(randomBytes);
        String rawToken = Base64.getUrlEncoder().withoutPadding().encodeToString(randomBytes);

        RefreshToken entity = RefreshToken.builder()
                .tokenHash(sha256(rawToken))
                .user(user)
                .expiresAt(Instant.now().plusMillis(refreshExpirationMs))
                .revoked(false)
                .build();
        refreshTokenRepository.save(entity);
        return rawToken;
    }

    @Transactional(noRollbackFor = ApiException.class)
    public RotationResult validateAndRotate(String rawToken) {
        Instant now = Instant.now();
        RefreshToken existing = refreshTokenRepository.findByTokenHash(sha256(rawToken))
                .orElseThrow(() -> ApiException.unauthorized("INVALID_TOKEN", "Refresh token is invalid."));

        User user = existing.getUser();
        if (existing.isRevoked()) {
            // A revoked-token replay indicates possible theft; invalidate the user's token family.
            revokeAllForUser(user.getUserId());
            throw ApiException.unauthorized("INVALID_TOKEN", "Refresh token is expired or revoked.");
        }
        if (existing.getExpiresAt().isBefore(now)) {
            throw ApiException.unauthorized("INVALID_TOKEN", "Refresh token is expired or revoked.");
        }

        if (!user.getAccountStatus().canAuthenticate()) {
            throw ApiException.forbidden("ACCOUNT_INACTIVE", "Account is not permitted to refresh tokens.");
        }

        if (!rotationEnabled) {
            return new RotationResult(user, rawToken);
        }

        int revoked = refreshTokenRepository.revokeIfActive(existing.getId(), now);
        if (revoked == 0) {
            // Another request rotated this token after our read; treat this as token reuse.
            revokeAllForUser(user.getUserId());
            throw ApiException.unauthorized("INVALID_TOKEN", "Refresh token is expired or revoked.");
        }

        String replacement = issueToken(user);
        return new RotationResult(user, replacement);
    }

    @Transactional
    public void revokeToken(String rawToken, Long expectedUserId) {
        refreshTokenRepository.findByTokenHash(sha256(rawToken))
                .ifPresent(token -> {
                    if (token.getUser().getUserId().equals(expectedUserId) && !token.isRevoked()) {
                        token.setRevoked(true);
                        token.setRevokedAt(Instant.now());
                        refreshTokenRepository.save(token);
                    }
                });
    }

    @Transactional
    public void revokeAllForUser(Long userId) {
        refreshTokenRepository.revokeAllActiveByUserId(userId, Instant.now());
    }

    private static String sha256(String rawToken) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(rawToken.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 algorithm unavailable", ex);
        }
    }
}
