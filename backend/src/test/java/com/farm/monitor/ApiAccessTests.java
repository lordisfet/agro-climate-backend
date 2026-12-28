package com.farm.monitor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.forwardedUrl;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;

import com.farm.monitor.repositories.UserRepository;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ApiAccessTests {
    private static final String NEW_USER = """
            {"role":"%s","name":"Test","secondName":"Testenko","username":"testuser",
             "phone":"+380501112233","telegramChatId":"100200","password":"Str0ng-pass"}""";

    @Autowired MockMvc mvc;
    @Autowired UserRepository users;

    @BeforeEach
    void setUp() {
        users.deleteAll();
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "/api/v1/measurements", "/api/v1/measurements/building/1", "/api/v1/nodes",
            "/api/v1/locations/factories", "/api/v1/users", "/api/v1/auth/me", "/api/v1/buildings",
            "/api/v1/buildings/1/alerts", "/api/v1/events"})
    void anonymousCannotReadApi(String url) throws Exception {
        mvc.perform(get(url)).andExpect(status().isUnauthorized());
    }

    @ParameterizedTest
    @ValueSource(strings = {"/login", "/buildings/1"})
    void sitePagesOpenWithoutLogin(String url) throws Exception {
        mvc.perform(get(url)).andExpect(status().isOk()).andExpect(forwardedUrl("/index.html"));
        mvc.perform(get("/index.html")).andExpect(status().isOk());
    }

    @ParameterizedTest
    @ValueSource(strings = {"/v3/api-docs", "/swagger-ui/index.html", "/actuator", "/h2-console"})
    void serviceUrlsRequireLogin(String url) throws Exception {
        mvc.perform(get(url)).andExpect(status().isUnauthorized());
    }

    @Test
    void analystReadsDataButNotUsers() throws Exception {
        mvc.perform(get("/api/v1/locations/factories").with(user("a").roles("ANALIST"))).andExpect(status().isOk());
        mvc.perform(get("/api/v1/users").with(user("a").roles("ANALIST"))).andExpect(status().isForbidden());
    }

    @Test
    void createdUserLogsInAndReadsData() throws Exception {
        createUser("ANALIST", 201);

        MockHttpSession session = (MockHttpSession) login("Str0ng-pass")
                .andReturn().getRequest().getSession(false);

        mvc.perform(get("/api/v1/nodes").session(session)).andExpect(status().isOk());
    }

    @Test
    void siteLoginKeepsSessionUntilLogout() throws Exception {
        createUser("ANALIST", 201);
        login("Str0ng-pass").andExpect(status().isOk());
        MockHttpSession session = (MockHttpSession) login("Str0ng-pass")
                .andExpect(jsonPath("$.username").value("testuser"))
                .andExpect(jsonPath("$.role").value("ANALIST"))
                .andReturn().getRequest().getSession(false);

        mvc.perform(get("/api/v1/auth/me").session(session)).andExpect(status().isOk());
        mvc.perform(get("/api/v1/buildings").session(session)).andExpect(status().isOk());
        mvc.perform(post("/api/v1/auth/logout").session(session)).andExpect(status().isNoContent());
        assertThat(session.isInvalid()).isTrue();
    }

    @Test
    void siteLoginRejectsWrongPasswordAndDisabledUser() throws Exception {
        createUser("ANALIST", 201);
        login("wrong-pass").andExpect(status().isUnauthorized());

        var disabled = users.findByUsername("testuser").orElseThrow();
        disabled.setActive(false);
        users.save(disabled);
        login("Str0ng-pass").andExpect(status().isUnauthorized());
    }

    @Test
    void workerRoleIsRejected() throws Exception {
        createUser("WORKER", 400);
        assertThat(users.count()).isZero();
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "{\"temperature\":20,\"gatewayTime\":\"2026-01-01T00:00:00Z\"}",
            "{\"devEUI\":\"AA\",\"temperature\":20}",
            "{\"devEUI\":\"AA\",\"gatewayTime\":\"2026-01-01T00:00:00Z\"}",
            "{broken"})
    void gatewayGets400ForInvalidPacket(String body) throws Exception {
        mvc.perform(post("/api/v1/measurements").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest());
    }

    @Test
    void wrongBuildingIdReturns400() throws Exception {
        mvc.perform(get("/api/v1/measurements/building/abc").with(user("a"))).andExpect(status().isBadRequest());
    }

    private ResultActions login(String password) throws Exception {
        return mvc.perform(post("/api/v1/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"testuser\",\"password\":\"" + password + "\"}"));
    }

    private void createUser(String role, int expectedStatus) throws Exception {
        mvc.perform(post("/api/v1/users").with(user("admin").roles("ADMIN"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(NEW_USER.formatted(role)))
                .andExpect(status().is(expectedStatus));
    }
}
