package com.mo2na.security;

import com.mo2na.exceptions.ApiException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpMethod;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerExceptionResolver;

import java.io.IOException;
import java.util.Set;

/**
 * Blocks normal application endpoints when an authenticated user has mustChangePassword = true (FR-006).
 */
@Component
public class ForcedPasswordChangeFilter extends OncePerRequestFilter {

    private static final Set<String> ALLOWED_PATHS = Set.of(
            "/api/auth/change-password",
            "/api/auth/logout",
            "/api/auth/me",
            "/api/auth/refresh",
            "/error"
    );

    private final HandlerExceptionResolver resolver;

    public ForcedPasswordChangeFilter(@Qualifier("handlerExceptionResolver") HandlerExceptionResolver resolver) {
        this.resolver = resolver;
    }

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain filterChain
    ) throws ServletException, IOException {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication != null && authentication.getPrincipal() instanceof CustomUserDetails userDetails) {
            if (userDetails.isMustChangePassword() && !isAllowedDuringForcedChange(request)) {
                var resolved = resolver.resolveException(
                        request,
                        response,
                        null,
                        ApiException.forbidden(
                                "PASSWORD_CHANGE_REQUIRED",
                                "You must change your temporary password before accessing this resource."
                        )
                );
                if (resolved == null && !response.isCommitted()) {
                    response.sendError(HttpServletResponse.SC_FORBIDDEN,
                            "You must change your temporary password before accessing this resource.");
                }
                return;
            }
        }

        filterChain.doFilter(request, response);
    }

    private boolean isAllowedDuringForcedChange(HttpServletRequest request) {
        String path = request.getServletPath();
        if (path == null || path.isEmpty()) {
            path = request.getRequestURI();
        }
        if (ALLOWED_PATHS.contains(path)) {
            return true;
        }
        return HttpMethod.POST.matches(request.getMethod()) && "/api/auth/login".equals(path);
    }
}
