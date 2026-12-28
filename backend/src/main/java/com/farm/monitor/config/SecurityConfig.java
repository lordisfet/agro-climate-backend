package com.farm.monitor.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.servlet.util.matcher.PathPatternRequestMatcher;

import com.farm.monitor.enums.Role;

import jakarta.servlet.DispatcherType;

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
                // Завершение уже разрешённого запроса (SSE), новый запрос так прийти не может
                .dispatcherTypeMatchers(DispatcherType.ASYNC).permitAll()
                .requestMatchers(HttpMethod.PUT, "/api/v1/nodes/*/zone").hasRole(Role.ADMIN.toString())
                .requestMatchers("/api/v1/users/**").hasRole(Role.ADMIN.toString())
                // Шлюз не входит по паролю, его ключ проверяет GatewayApiKeyFilter; всё остальное только для вошедших
                .requestMatchers(gatewayRequests).permitAll()
                .requestMatchers(HttpMethod.POST, "/api/v1/auth/login").permitAll()
                // Файлы сайта открыты, иначе не загрузится сама страница входа. Данных в них нет
                .requestMatchers(HttpMethod.GET, "/", "/index.html", "/login", "/buildings/*",
                        "/*.js", "/*.css", "/favicon.ico", "/media/**", "/assets/**").permitAll()
                .requestMatchers("/error").permitAll()
                .anyRequest().authenticated() 
            )
            // Вход и выход: AuthController, страница входа: Angular
            .exceptionHandling(ex -> ex.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
            .logout(logout -> logout.disable());

        return http.build();
    }

    @Bean
    public AuthenticationManager authenticationManager(AuthenticationConfiguration configuration) throws Exception {
        return configuration.getAuthenticationManager();
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }
}