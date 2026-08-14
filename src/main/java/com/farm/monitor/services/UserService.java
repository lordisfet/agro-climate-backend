package com.farm.monitor.services;

import java.util.List;

import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import com.farm.monitor.dto.user.NewUserDTO;
import com.farm.monitor.dto.user.UserDTO;
import com.farm.monitor.entities.User;
import com.farm.monitor.repositories.UserRepository;

import io.swagger.v3.oas.annotations.parameters.RequestBody;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class UserService {
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;

    public List<UserDTO> getAllUsers() {
        return userRepository.findAll().stream()
                .map(UserDTO::new)
                .toList();
    }

    public void createUser(NewUserDTO newUserDTO) {
        if (userRepository.findByUsername(newUserDTO.username()).isPresent()) {
            throw new IllegalArgumentException("Username already exists");
        }
        if (newUserDTO.phone() != null && userRepository.findByPhone(newUserDTO.phone()).isPresent()) {
            throw new IllegalArgumentException("Phone number already exists");
        }
        if (newUserDTO.telegramChatId() != null && userRepository.findByTelegramChatId(newUserDTO.telegramChatId()).isPresent()) {
            throw new IllegalArgumentException("Telegram chat ID already exists");
        }
        if (newUserDTO.password() == null || newUserDTO.password().isEmpty()) {
            throw new IllegalArgumentException("Password cannot be null or empty");
        }

        User user = new User();
        user.setRole(newUserDTO.role());
        user.setName(newUserDTO.name());
        user.setSecondName(newUserDTO.secondName());
        user.setUsername(newUserDTO.username());
        user.setPhone(newUserDTO.phone());
        user.setTelegramChatId(newUserDTO.telegramChatId());
        user.setPasswordHash(passwordEncoder.encode(newUserDTO.password()));

        userRepository.save(user);
    }
}
