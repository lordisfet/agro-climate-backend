package com.farm.monitor.services;

import java.io.IOException;
import java.time.Duration;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CopyOnWriteArrayList;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.ContextClosedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter.SseEventBuilder;

/**
 * Сообщает открытым сайтам, что в корпусе появились новые данные (Server-Sent Events).
 * Передаётся только номер корпуса: сами данные сайт запрашивает обычным API.
 */
@Service
public class LiveUpdateService {
    private static final Logger logger = LoggerFactory.getLogger(LiveUpdateService.class);
    // После закрытия браузер подключается снова, и вход проверяется заново
    private static final Duration CONNECTION_LIFETIME = Duration.ofMinutes(10);

    private final List<SseEmitter> clients = new CopyOnWriteArrayList<>();

    public SseEmitter connect() {
        SseEmitter client = new SseEmitter(CONNECTION_LIFETIME.toMillis());
        client.onCompletion(() -> clients.remove(client));
        client.onTimeout(client::complete);
        client.onError(error -> clients.remove(client));
        clients.add(client);

        // Сразу отправляем строку, чтобы браузер увидел открытое соединение
        send(client, SseEmitter.event().comment("connected"));
        return client;
    }

    /** Асинхронно: медленный браузер не должен задерживать ответ шлюзу. */
    @Async
    public void buildingUpdated(Long buildingId) {
        sendToAll(() -> SseEmitter.event().name("building-updated").data(Map.of("buildingId", buildingId)));
    }

    /** Без данных прокси может закрыть соединение, а пропавшие клиенты остались бы в списке. */
    @Scheduled(fixedRate = 25_000)
    void heartbeat() {
        sendToAll(() -> SseEmitter.event().comment("ping"));
    }

    /** Иначе открытые соединения задерживали бы остановку сервера. */
    @EventListener(ContextClosedEvent.class)
    void disconnectAll() {
        clients.forEach(SseEmitter::complete);
    }


    private void sendToAll(java.util.function.Supplier<SseEventBuilder> event) {
        clients.forEach(client -> send(client, event.get()));
    }

    private void send(SseEmitter client, SseEventBuilder event) {
        try {
            client.send(event);
        } catch (IOException | IllegalStateException e) {
            // Вкладку закрыли: обычная ситуация
            logger.debug("Live update client disconnected: {}", e.getMessage());
            clients.remove(client);
        }
    }
}
