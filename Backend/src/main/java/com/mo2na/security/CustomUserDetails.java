package com.mo2na.security;

import com.mo2na.model.AccountStatus;
import com.mo2na.model.Role;
import com.mo2na.model.User;
import lombok.Getter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.util.Collection;
import java.util.List;

/**
 * Spring Security UserDetails adapter exposing Mo2na user identity and role authorities.
 */
@Getter
public class CustomUserDetails implements UserDetails {

    private final Long userId;
    private final String employeeId;
    private final String username;
    private final String password;
    private final Role role;
    private final AccountStatus accountStatus;
    private final boolean mustChangePassword;
    private final Collection<? extends GrantedAuthority> authorities;

    public CustomUserDetails(User user) {
        this.userId = user.getUserId();
        this.employeeId = user.getEmployeeId();
        this.username = user.getUsername();
        this.password = user.getPasswordHash();
        this.role = user.getRole();
        this.accountStatus = user.getAccountStatus();
        this.mustChangePassword = user.isMustChangePassword();
        this.authorities = List.of(new SimpleGrantedAuthority("ROLE_" + user.getRole().name()));
    }

    @Override
    public boolean isAccountNonExpired() {
        return true;
    }

    @Override
    public boolean isAccountNonLocked() {
        return true;
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true;
    }

    @Override
    public boolean isEnabled() {
        return accountStatus != null && accountStatus.canAuthenticate();
    }
}
