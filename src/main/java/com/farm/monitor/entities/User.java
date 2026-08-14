package com.farm.monitor.entities;

import java.time.Instant;
import java.util.UUID;

import org.hibernate.annotations.CreationTimestamp;

import com.farm.monitor.config.ValidationConfig;
import com.farm.monitor.dto.User.NewUserDTO;
import com.farm.monitor.dto.User.UserDTO;
import com.farm.monitor.enums.Role;

import jakarta.persistence.CheckConstraint;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
public class User {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    @Column(name = "id", nullable = false, unique = true)
    private UUID id;

    @Enumerated(EnumType.STRING)
    @Column(name = "role", nullable = false, length = ValidationConfig.NAME_MAX_LENGTH)
    private Role role;

    @Column(name = "name", nullable = true, length = ValidationConfig.NAME_MAX_LENGTH)
    private String name;

    @Column(name = "second_name", nullable = true, length = ValidationConfig.NAME_MAX_LENGTH)
    private String secondName;

    @Column(name = "username", nullable = false, unique = true, length = ValidationConfig.NAME_MAX_LENGTH)
    private String username;

    @Column(name = "phone", nullable = false, unique = true, check = 
    @CheckConstraint(name = "phone_check", constraint = "phone ~ '^\\+?[1-9]\\d{1,14}$'"))
    private String phone;

    @Column(name = "telegram_chat_id", unique = true)
    private String telegramChatId;

    @Column(name = "password_hash", nullable = false)
    private String passwordHash;

    @Column(name = "is_active", nullable = false)
    private Boolean active = true;

    @Column(name = "created_at", nullable = false, updatable = false)
    @CreationTimestamp
    private Instant createdAt;

    public User(UserDTO userDTO) {
        this.role = userDTO.role();
        this.name = userDTO.name();
        this.secondName = userDTO.secondName();
        this.username = userDTO.username();
        this.phone = userDTO.phone();
        this.telegramChatId = userDTO.telegramChatId();
        this.passwordHash = userDTO.passwordHash();
        this.active = userDTO.active();
    }

    // public User(NewUserDTO newUserDTO) {
    //     this.role = newUserDTO.role();
    //     this.name = newUserDTO.name();
    //     this.secondName = newUserDTO.secondName();
    //     this.username = newUserDTO.username();
    //     this.phone = newUserDTO.phone();
    //     this.telegramChatId = newUserDTO.telegramChatId();
    //     this.passwordHash = newUserDTO.password();
    //     this.active = newUserDTO.active();
    //     this.createdAt = Instant.now();
    // }
}
