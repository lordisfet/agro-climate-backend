package com.farm.monitor.dto.user;

import org.springframework.beans.factory.annotation.Value;

import com.farm.monitor.config.ValidationConfig;
import com.farm.monitor.enums.Role;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record NewUserDTO(
    @NotNull(message = "Role cannot be null")
    Role role,

    @Size(min = ValidationConfig.NAME_MIN_LENGTH, max = ValidationConfig.NAME_MAX_LENGTH, message = "Name must be between " + ValidationConfig.NAME_MIN_LENGTH + " and " + ValidationConfig.NAME_MAX_LENGTH + " characters")
    String name,

    @Size(min = ValidationConfig.NAME_MIN_LENGTH, max = ValidationConfig.NAME_MAX_LENGTH, message = "Second name must be between " + ValidationConfig.NAME_MIN_LENGTH + " and " + ValidationConfig.NAME_MAX_LENGTH + " characters")
    String secondName,

    @NotBlank(message = "Username cannot be blank")
    @Size(min = ValidationConfig.NAME_MIN_LENGTH, max = ValidationConfig.NAME_MAX_LENGTH, message = "Username must be between " + ValidationConfig.NAME_MIN_LENGTH + " and " + ValidationConfig.NAME_MAX_LENGTH + " characters")
    String username,

    @NotBlank(message = "Phone number cannot be blank")
    @Size(max = ValidationConfig.PHONE_MAX_LENGTH, message = "Phone number must be at most " + ValidationConfig.PHONE_MAX_LENGTH + " characters")
    String phone,

    @NotBlank(message = "Telegram chat ID cannot be blank")
    @Size(max = ValidationConfig.TELEGRAM_CHAT_ID_MAX_LENGTH, message = "Telegram chat ID must be at most " + ValidationConfig.TELEGRAM_CHAT_ID_MAX_LENGTH + " characters")
    String telegramChatId,

    @NotBlank(message = "Password cannot be blank")
    @Size(min = ValidationConfig.PASSWORD_MIN_LENGTH, max = ValidationConfig.PASSWORD_MAX_LENGTH, message = "Password must be between " + ValidationConfig.PASSWORD_MIN_LENGTH + " and " + ValidationConfig.PASSWORD_MAX_LENGTH + " characters")
    String password
) {}
