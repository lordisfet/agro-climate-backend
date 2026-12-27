package com.farm.monitor.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;

import com.farm.monitor.enums.Role;

@Configuration
@EnableWebSecurity
public class SecurityConfig {

    @Bean
    public SecurityFilterChain securityFilterChain(
            HttpSecurity http,
            @Value("${gateway.api-key}") String gatewayApiKey,
            @Value("${gateway.api-key-required}") boolean gatewayApiKeyRequired
    ) throws Exception {
        var gatewayRequests = PathPatternRequestMatcher.withDefaults()
                .matcher(HttpMethod.POST, "/api/v1/measurements");

        http
            .addFilterBefore(
                new GatewayApiKeyFilter(gatewayRequests, gatewayApiKey, gatewayApiKeyRequired),
                UsernamePasswordAuthenticationFilter.class)
            .csrf(csrf -> csrf.disable()) 
            .authorizeHttpRequests(auth -> auth
                .requestMatchers("/api/v1/users/**").hasRole(Role.ADMIN.toString())
                // Шлюз не входит по паролю, его ключ проверяет GatewayApiKeyFilter; всё остальное только для вошедших
                .requestMatchers(gatewayRequests).permitAll()
                .anyRequest().authenticated() 
            )
            // Для API отвечаем 401, а не перенаправлением на страницу входа
            .exceptionHandling(ex -> ex
                .defaultAuthenticationEntryPointFor(
                    new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED),
                    PathPatternRequestMatcher.withDefaults().matcher("/api/**"))
            )
            .formLogin(form -> form
                .defaultSuccessUrl("/index.html", true) 
                .permitAll()
            )
            .logout(logout -> logout.permitAll());

        return http.build();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}