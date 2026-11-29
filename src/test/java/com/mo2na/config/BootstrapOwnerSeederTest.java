package com.mo2na.config;

import com.mo2na.model.AccountStatus;
import com.mo2na.model.Role;
import com.mo2na.model.User;
import com.mo2na.repositories.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class BootstrapOwnerSeederTest {

    @Mock
    private UserRepository userRepository;

    private PasswordEncoder passwordEncoder;
    private BootstrapOwnerSeeder seeder;

    @BeforeEach
    void setUp() {
        passwordEncoder = new BCryptPasswordEncoder();
        seeder = new BootstrapOwnerSeeder(userRepository, passwordEncoder);
        ReflectionTestUtils.setField(seeder, "ownerUsername", "owner.admin");
        ReflectionTestUtils.setField(seeder, "ownerEmployeeId", "EMP-00001");
        ReflectionTestUtils.setField(seeder, "ownerFullName", "System Owner");
        ReflectionTestUtils.setField(seeder, "ownerPassword", "OwnerPass123");
        ReflectionTestUtils.setField(seeder, "mustChangePassword", false);
    }

    @Test
    void seedsFirstOwnerWhenNoOwnerExists() {
        when(userRepository.existsByRole(Role.OWNER)).thenReturn(false);
        when(userRepository.existsByUsername("owner.admin")).thenReturn(false);
        when(userRepository.existsByEmployeeId("EMP-00001")).thenReturn(false);

        seeder.run();

        ArgumentCaptor<User> captor = ArgumentCaptor.forClass(User.class);
        verify(userRepository).save(captor.capture());

        User saved = captor.getValue();
        assertEquals("owner.admin", saved.getUsername());
        assertEquals("EMP-00001", saved.getEmployeeId());
        assertEquals("System Owner", saved.getFullName());
        assertEquals(Role.OWNER, saved.getRole());
        assertEquals(AccountStatus.ACTIVE, saved.getAccountStatus());
        assertTrue(passwordEncoder.matches("OwnerPass123", saved.getPasswordHash()));
        assertNull(saved.getCreatedBy());
        assertNull(saved.getUpdatedAt());
        assertNull(saved.getUpdatedBy());
    }

    @Test
    void skipsSeedingWhenOwnerAlreadyExists() {
        when(userRepository.existsByRole(Role.OWNER)).thenReturn(true);

        seeder.run();

        verify(userRepository, never()).save(any(User.class));
    }
}
