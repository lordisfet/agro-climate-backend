package com.farm.monitor.services;

import java.time.Duration;
import java.time.Instant;

import java.util.List;

import org.springframework.stereotype.Service;

import com.farm.monitor.entities.Alert;
import com.farm.monitor.entities.ControlRule;
import com.farm.monitor.entities.Measurement;
import com.farm.monitor.notifications.AlertMessageGenerator;
import com.farm.monitor.notifications.TelegramBotService;
import com.farm.monitor.repositories.AlertRepository;

import jakarta.transaction.Transactional;
import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class AlertService {
    private static final Duration REMINDER_INTERVAL = Duration.ofHours(1);

    private final AlertRepository alertRepository;
    private final AlertMessageGenerator alertMessageGenerator;
    private final TelegramBotService telegramBotService;
    
    /**
     * В базу пишется каждая тревога. Сообщение отправляется, только когда параметр вышел за норму,
     * и затем раз в REMINDER_INTERVAL, пока он не вернётся.
     */
    @Transactional
    public void createAlert(Measurement measurement, List<ControlRule> rules) {
        if (rules.isEmpty()) {
            return;
        }

        Instant now = Instant.now();
        String message = alertMessageGenerator.messageGenerate(measurement, rules);

        Alert alert = new Alert();
        alert.setMeasurement(measurement);
        alert.setViolatedRules(rules);
        alert.setMessage(message);
        alert.setCreatedAt(now);

        alertRepository.save(alert);

        if (rules.stream().anyMatch(rule -> shouldNotify(rule, now))) {
            // В сообщении перечислены все нарушения, поэтому отсчёт начинается заново для каждого
            rules.forEach(rule -> rule.setLastNotifiedAt(now));
            telegramBotService.sendAlert(message);
        }
    }

    private boolean shouldNotify(ControlRule rule, Instant now) {
        return rule.getLastNotifiedAt() == null
                || !now.isBefore(rule.getLastNotifiedAt().plus(REMINDER_INTERVAL));
    }
}
