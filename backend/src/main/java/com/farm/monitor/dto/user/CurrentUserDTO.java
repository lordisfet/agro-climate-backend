package com.farm.monitor.dto.user;

import org.springframework.security.core.Authentication;

public record CurrentUserDTO(String username, String role) {
    public CurrentUserDTO(Authentication authentication) {
        this(
            authentication.getName(),
            authentication.getAuthorities().stream()
                .map(authority -> authority.getAuthority())
                .filter(authority -> authority.startsWith("ROLE_"))
                .map(authority -> authority.substring("ROLE_".length()))
                .findFirst()
                .orElse(null)
        );
    }
}
