package com.farm.monitor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import com.farm.monitor.config.GatewayApiKeyFilter;

class GatewayApiKeyTests {
    // Датчика нет в базе, поэтому 400 означает: запрос прошёл проверку ключа и дошёл до сервиса
    private static final int PASSED_KEY_CHECK = 400;

    @Nested
    @SpringBootTest(properties = {"gateway.api-key=test-key", "gateway.api-key-required=false"})
    @AutoConfigureMockMvc
    @ActiveProfiles("test")
    @ExtendWith(OutputCaptureExtension.class)
    class SoftMode {
        @Autowired MockMvc mvc;

        @Test
        void acceptsButLogsMissingAndWrongKey(CapturedOutput output) throws Exception {
            mvc.perform(measurement()).andExpect(status().is(PASSED_KEY_CHECK));
            assertThat(output).contains("missing X-API-Key header: accepted");

            mvc.perform(measurement().header("X-API-Key", "bad-value")).andExpect(status().is(PASSED_KEY_CHECK));
            assertThat(output).contains("wrong X-API-Key header: accepted").doesNotContain("bad-value");
        }

        @Test
        void validKeyIsNotLogged(CapturedOutput output) throws Exception {
            mvc.perform(measurement().header("X-API-Key", "test-key")).andExpect(status().is(PASSED_KEY_CHECK));
            assertThat(output).doesNotContain("X-API-Key header");
        }
    }

    @Nested
    @SpringBootTest(properties = {"gateway.api-key=test-key", "gateway.api-key-required=true"})
    @AutoConfigureMockMvc
    @ActiveProfiles("test")
    class StrictMode {
        @Autowired MockMvc mvc;

        @Test
        void acceptsOnlyValidKey() throws Exception {
            mvc.perform(measurement()).andExpect(status().isUnauthorized());
            mvc.perform(measurement().header("X-API-Key", "wrong")).andExpect(status().isUnauthorized());
            mvc.perform(measurement().header("X-API-Key", "test-key")).andExpect(status().is(PASSED_KEY_CHECK));
        }

        @Test
        void keyDoesNotAllowReading() throws Exception {
            mvc.perform(get("/api/v1/measurements").header("X-API-Key", "test-key"))
                    .andExpect(status().isUnauthorized());
        }
    }

    @Test
    void strictModeWithoutKeyDoesNotStart() {
        assertThatThrownBy(() -> new GatewayApiKeyFilter(request -> true, "", true))
                .isInstanceOf(IllegalStateException.class);
    }

    private static MockHttpServletRequestBuilder measurement() {
        return post("/api/v1/measurements").contentType(MediaType.APPLICATION_JSON)
                .content("{\"devEUI\":\"FFFFFFFFFFFFFFFF\",\"temperature\":20,\"gatewayTime\":\"2026-01-01T00:00:00Z\"}");
    }
}
