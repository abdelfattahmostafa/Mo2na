package com.mo2na.repositories;

import com.mo2na.model.Role;
import com.mo2na.model.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByUsernameAndEmployeeId(String username, String employeeId);

    boolean existsByRole(Role role);

    boolean existsByUsername(String username);

    boolean existsByEmployeeId(String employeeId);
}
