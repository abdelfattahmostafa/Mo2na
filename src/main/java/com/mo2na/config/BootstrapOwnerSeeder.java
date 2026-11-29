package com.mo2na.config;

import com.mo2na.model.AccountStatus;
import com.mo2na.model.Role;
import com.mo2na.model.User;
import com.mo2na.repositories.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Idempotently seeds the first OWNER account on startup if no OWNER exists (Sprint 1 bootstrap task).
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class BootstrapOwnerSeeder implements CommandLineRunner {

    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${app.bootstrap.owner.username:owner.admin}")
    private String ownerUsername;

    @Value("${app.bootstrap.owner.employee-id:EMP-00001}")
    private String ownerEmployeeId;

    @Value("${app.bootstrap.owner.full-name:System Owner}")
    private String ownerFullName;

    @Value("${app.bootstrap.owner.password:OwnerPass123}")
    private String ownerPassword;

    @Value("${app.bootstrap.owner.must-change-password:false}")
    private boolean mustChangePassword;

    @Override
    @Transactional
    public void run(String... args) {
        if (userRepository.existsByRole(Role.OWNER)) {
            return;
        }
        if (userRepository.existsByUsername(ownerUsername) || userRepository.existsByEmployeeId(ownerEmployeeId)) {
            log.warn("Bootstrap skipped: owner username or employeeId already exists.");
            return;
        }

        User owner = User.builder()
                .username(ownerUsername)
                .employeeId(ownerEmployeeId)
                .fullName(ownerFullName)
                .passwordHash(passwordEncoder.encode(ownerPassword))
                .role(Role.OWNER)
                .accountStatus(AccountStatus.ACTIVE)
                .mustChangePassword(mustChangePassword)
                .createdBy(null)
                .updatedAt(null)
                .updatedBy(null)
                .build();

        userRepository.save(owner);
        log.info("Seeded initial OWNER account: username='{}', employeeId='{}'", ownerUsername, ownerEmployeeId);
    }
}
