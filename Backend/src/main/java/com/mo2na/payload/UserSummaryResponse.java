package com.mo2na.payload;

import com.mo2na.model.AccountStatus;
import com.mo2na.model.Role;
import com.mo2na.model.User;

/**
 * Safe user representation exposed by auth endpoints; never includes passwordHash.
 */
public record UserSummaryResponse(
        Long userId,
        String employeeId,
        String username,
        String fullName,
        Role role,
        AccountStatus accountStatus,
        boolean mustChangePassword
) {
    public static UserSummaryResponse from(User user) {
        return new UserSummaryResponse(
                user.getUserId(),
                user.getEmployeeId(),
                user.getUsername(),
                user.getFullName(),
                user.getRole(),
                user.getAccountStatus(),
                user.isMustChangePassword()
        );
    }
}
