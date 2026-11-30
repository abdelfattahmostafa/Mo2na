package com.mo2na;

import org.springframework.boot.SpringApplication;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.security.autoconfigure.UserDetailsServiceAutoConfiguration;

/**
 * Mo2na application entry point.
 *
 * <p>{@code exclude = UserDetailsServiceAutoConfiguration.class} suppresses the
 * "generated security password" warning. The app uses {@code CustomUserDetailsService}
 * for authentication — Spring Boot's fallback in-memory user is never needed.
 */
@SpringBootApplication(exclude = {UserDetailsServiceAutoConfiguration.class})
@EnableScheduling
public class Mo2naApplication {

    public static void main(String[] args) {
        SpringApplication.run(Mo2naApplication.class, args);
    }

}
