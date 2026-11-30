package com.mo2na.model;

/**
 * Lifecycle states for a user account.
 */
public enum AccountStatus {
    ACTIVE,
    DEACTIVATED,
    DELETED;

    /**
     * Only ACTIVE accounts are permitted to authenticate or refresh tokens.
     */
    public boolean canAuthenticate() {
        return this == ACTIVE;
    }
}
