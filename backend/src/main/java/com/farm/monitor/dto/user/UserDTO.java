package com.farm.monitor.dto.user;

import java.time.Instant;

import com.farm.monitor.enums.Role;

public record UserDTO(
    Long id,
    Role role,
    String name,
    String secondName,
    String username,
    String phone,
    String telegramChatId,
    boolean active,
    Instant createdAt
) {
    public UserDTO(com.farm.monitor.entities.User user) {
        this(
            user.getId().getMostSignificantBits() & Long.MAX_VALUE, // Convert UUID to positive long
            user.getRole(),
            user.getName(),
            user.getSecondName(),
            user.getUsername(),
            user.getPhone(),
            user.getTelegramChatId(),
            user.getActive(),
            user.getCreatedAt()
        );
    }
}
