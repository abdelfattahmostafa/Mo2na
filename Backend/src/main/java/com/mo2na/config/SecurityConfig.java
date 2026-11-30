package com.mo2na.config;

import com.mo2na.security.ForcedPasswordChangeFilter;
import com.mo2na.security.JwtAuthenticationFilter;
import com.mo2na.security.RestAccessDeniedHandler;
import com.mo2na.security.RestAuthenticationEntryPoint;
import lombok.RequiredArgsConstructor;
import org.springframework.context.annotation.Bean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
import java.util.Arrays;
import java.util.List;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.Customizer;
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
    private final Environment environment;

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource(
            @Value("${application.cors.allowed-origins:http://localhost:3000}") String allowedOrigins
    ) {
        CorsConfiguration configuration = new CorsConfiguration();
        configuration.setAllowedOrigins(Arrays.stream(allowedOrigins.split(","))
                .map(String::trim).filter(origin -> !origin.isEmpty()).toList());
        configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        configuration.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept"));
        configuration.setExposedHeaders(List.of("Authorization"));
        configuration.setAllowCredentials(false);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", configuration);
        return source;
    }

    @Bean
    public FilterRegistrationBean<JwtAuthenticationFilter> jwtServletRegistration() {
        FilterRegistrationBean<JwtAuthenticationFilter> registration = new FilterRegistrationBean<>();
        registration.setFilter(jwtAuthenticationFilter);
        registration.setEnabled(false);
        return registration;
    }

    @Bean
    public FilterRegistrationBean<ForcedPasswordChangeFilter> forcedPasswordServletRegistration() {
        FilterRegistrationBean<ForcedPasswordChangeFilter> registration = new FilterRegistrationBean<>();
        registration.setFilter(forcedPasswordChangeFilter);
        registration.setEnabled(false);
        return registration;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        return http
                .csrf(AbstractHttpConfigurer::disable)
                .cors(Customizer.withDefaults())
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .exceptionHandling(ex -> ex
                        .authenticationEntryPoint(authenticationEntryPoint)
                        .accessDeniedHandler(accessDeniedHandler)
                )
                .authorizeHttpRequests(auth -> {
                    // Public authentication endpoints.
                    auth.requestMatchers(HttpMethod.POST, "/api/auth/login", "/api/auth/refresh").permitAll();
                    auth.requestMatchers("/error").permitAll();

                    // API documentation is exposed only when the explicit dev profile is active.
                    if (environment.acceptsProfiles(Profiles.of("dev"))) {
                        auth.requestMatchers("/v3/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll();
                    }

                    // Authenticated auth endpoints.
                    auth.requestMatchers(HttpMethod.POST, "/api/auth/logout", "/api/auth/change-password").authenticated();
                    auth.requestMatchers(HttpMethod.GET, "/api/auth/me").authenticated();

                    // Orders & Order History: OWNER, MANAGER, CASHIER.
                    auth.requestMatchers("/api/orders/**").hasAnyRole("OWNER", "MANAGER", "CASHIER");

                    // Operational inventory, batches, movements, stocktakes & approvals: OWNER explicitly blocked.
                    auth.requestMatchers(
                            "/api/inventory/**",
                            "/api/batches/**",
                            "/api/stock-receipts/**",
                            "/api/stock-movements/**",
                            "/api/stocktakes/**",
                            "/api/approvals/**",
                            "/api/requests/**"
                    ).hasAnyRole("MANAGER", "STOREKEEPER");

                    // Menu & Recipes: OWNER and MANAGER.
                    auth.requestMatchers("/api/menu/**", "/api/recipes/**").hasAnyRole("OWNER", "MANAGER");

                    // Executive & analytical modules: OWNER and MANAGER.
                    auth.requestMatchers(
                            "/api/dashboard/**",
                            "/api/reports/**",
                            "/api/forecasts/**",
                            "/api/purchase-suggestions/**",
                            "/api/waste-analytics/**",
                            "/api/audit-logs/**"
                    ).hasAnyRole("OWNER", "MANAGER");

                    // Staff management endpoints: hierarchy is enforced in the service layer.
                    auth.requestMatchers("/api/users/**").hasAnyRole("OWNER", "MANAGER");
                    auth.anyRequest().authenticated();
                })
                .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)
                .addFilterAfter(forcedPasswordChangeFilter, JwtAuthenticationFilter.class)
                .build();
    }
}
