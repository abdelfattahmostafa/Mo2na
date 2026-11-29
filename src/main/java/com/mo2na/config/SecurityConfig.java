package com.mo2na.config;

import com.mo2na.security.ForcedPasswordChangeFilter;
import com.mo2na.security.JwtAuthenticationFilter;
import com.mo2na.security.RestAccessDeniedHandler;
import com.mo2na.security.RestAuthenticationEntryPoint;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;

/**
 * Configures stateless JWT authentication, BCrypt hashing, and role-based access control (FR-003, FR-004, FR-195, BR-039).
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
@RequiredArgsConstructor
public class SecurityConfig {

    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final ForcedPasswordChangeFilter forcedPasswordChangeFilter;
    private final RestAuthenticationEntryPoint authenticationEntryPoint;
    private final RestAccessDeniedHandler accessDeniedHandler;

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        return http
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint(authenticationEntryPoint)
                        .accessDeniedHandler(accessDeniedHandler)
                )
                .authorizeHttpRequests(auth -> auth
                        // Public authentication & docs endpoints
                        .requestMatchers(HttpMethod.POST, "/api/auth/login", "/api/auth/refresh").permitAll()
                        .requestMatchers("/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html", "/error").permitAll()

                        // Authenticated auth endpoints
                        .requestMatchers(HttpMethod.POST, "/api/auth/logout", "/api/auth/change-password").authenticated()
                        .requestMatchers(HttpMethod.GET, "/api/auth/me").authenticated()

                        // Orders & Order History: OWNER, MANAGER, CASHIER (OWNER allowed per project decision)
                        .requestMatchers("/api/orders/**").hasAnyRole("OWNER", "MANAGER", "CASHIER")

                        // Operational inventory, batches, movements, stocktakes & approvals: OWNER explicitly blocked (FR-195, BR-039)
                        .requestMatchers(
                                "/api/inventory/**",
                                "/api/batches/**",
                                "/api/stock-receipts/**",
                                "/api/stock-movements/**",
                                "/api/stocktakes/**",
                                "/api/approvals/**",
                                "/api/requests/**"
                        ).hasAnyRole("MANAGER", "STOREKEEPER")

                        // Menu & Recipes: OWNER and MANAGER
                        .requestMatchers("/api/menu/**", "/api/recipes/**").hasAnyRole("OWNER", "MANAGER")

                        // Executive & analytical modules: OWNER and MANAGER
                        .requestMatchers(
                                "/api/dashboard/**",
                                "/api/reports/**",
                                "/api/forecasts/**",
                                "/api/purchase-suggestions/**",
                                "/api/waste-analytics/**",
                                "/api/audit-logs/**"
                        ).hasAnyRole("OWNER", "MANAGER")

                        // Staff management endpoints: OWNER and MANAGER (fine-grained hierarchy enforced in service/method security)
                        .requestMatchers("/api/users/**").hasAnyRole("OWNER", "MANAGER")

                        .anyRequest().authenticated()
                )
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterAfter(forcedPasswordChangeFilter, JwtAuthenticationFilter.class)
                .build();
    }
}
