package com.mo2na.controller;

import com.mo2na.payload.ApiResponse;
import com.mo2na.payload.ChangePasswordRequest;
import com.mo2na.payload.ChangePasswordResponse;
import com.mo2na.payload.LoginRequest;
import com.mo2na.payload.LoginResponse;
import com.mo2na.payload.LogoutRequest;
import com.mo2na.payload.RefreshTokenRequest;
import com.mo2na.payload.RefreshTokenResponse;
import com.mo2na.payload.UserSummaryResponse;
import com.mo2na.security.SecurityUtils;
import com.mo2na.service.AuthService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * REST endpoints for authentication and token session management (Module 01 API Contract).
 */
@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;

    @PostMapping("/login")
    public ResponseEntity<ApiResponse<LoginResponse>> login(@Valid @RequestBody LoginRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(authService.login(request)));
    }

    @PostMapping("/refresh")
    public ResponseEntity<ApiResponse<RefreshTokenResponse>> refresh(@Valid @RequestBody RefreshTokenRequest request) {
        return ResponseEntity.ok(ApiResponse.ok(authService.refresh(request)));
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@RequestBody(required = false) LogoutRequest request) {
        authService.logout(request, SecurityUtils.getCurrentUserId());
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/me")
    public ResponseEntity<ApiResponse<UserSummaryResponse>> getCurrentUser() {
        return ResponseEntity.ok(ApiResponse.ok(authService.getCurrentUser(SecurityUtils.getCurrentUserId())));
    }

    @PostMapping("/change-password")
    public ResponseEntity<ApiResponse<ChangePasswordResponse>> changePassword(
            @Valid @RequestBody ChangePasswordRequest request
    ) {
        return ResponseEntity.ok(ApiResponse.ok(
                authService.changePassword(SecurityUtils.getCurrentUserId(), request)
        ));
    }
}
