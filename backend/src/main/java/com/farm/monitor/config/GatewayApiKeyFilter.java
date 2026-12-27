package com.farm.monitor.config;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Проверяет ключ шлюза в заголовке X-API-Key.
 * Мягкий режим (required = false): запрос без верного ключа принимается, но попадает в лог.
 */
public class GatewayApiKeyFilter extends OncePerRequestFilter {
    public static final String HEADER = "X-API-Key";
    private static final Logger log = LoggerFactory.getLogger(GatewayApiKeyFilter.class);

    private final RequestMatcher protectedRequests;
    private final byte[] expectedKey;
    private final boolean required;

    public GatewayApiKeyFilter(RequestMatcher protectedRequests, String expectedKey, boolean required) {
        if (required && expectedKey.isBlank()) {
            throw new IllegalStateException("gateway.api-key-required=true, but gateway.api-key is empty");
        }
        if (expectedKey.isBlank()) {
            log.warn("gateway.api-key is not set: measurements are accepted without a key check");
        }
        this.protectedRequests = protectedRequests;
        this.expectedKey = expectedKey.strip().getBytes(StandardCharsets.UTF_8);
        this.required = required;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return expectedKey.length == 0 || !protectedRequests.matches(request);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String key = request.getHeader(HEADER);
        // MessageDigest.isEqual: время сравнения не подсказывает, сколько символов угадано
        boolean valid = key != null && MessageDigest.isEqual(expectedKey, key.getBytes(StandardCharsets.UTF_8));

        if (!valid) {
            log.warn("Measurement from {} with {} {} header: {}", request.getRemoteAddr(),
                    key == null ? "missing" : "wrong", HEADER, required ? "rejected" : "accepted (soft mode)");
            if (required) {
                response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
                return;
            }
        }

        chain.doFilter(request, response);
    }
}
