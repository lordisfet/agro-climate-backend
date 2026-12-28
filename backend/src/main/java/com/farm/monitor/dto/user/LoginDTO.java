package com.farm.monitor.dto.user;

import jakarta.validation.constraints.NotBlank;

public record LoginDTO(@NotBlank String username, @NotBlank String password) {
    // Пароль не должен попасть в лог
    @Override
    public String toString() {
        return "LoginDTO[username=" + username + "]";
    }
}
