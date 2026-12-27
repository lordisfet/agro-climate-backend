package com.farm.monitor;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestBuilders.formLogin;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.security.test.web.servlet.response.SecurityMockMvcResultMatchers.authenticated;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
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
            "/api/v1/locations/factories", "/api/v1/users"})
    void anonymousCannotReadApi(String url) throws Exception {
        mvc.perform(get(url)).andExpect(status().isUnauthorized());
    }

    @Test
    void anonymousIsSentToLoginPageFromSite() throws Exception {
        mvc.perform(get("/index.html").accept(MediaType.TEXT_HTML)).andExpect(status().is3xxRedirection());
    }

    @Test
    void analystReadsDataButNotUsers() throws Exception {
        mvc.perform(get("/api/v1/locations/factories").with(user("a").roles("ANALIST"))).andExpect(status().isOk());
        mvc.perform(get("/api/v1/users").with(user("a").roles("ANALIST"))).andExpect(status().isForbidden());
    }

    @Test
    void createdUserLogsInAndReadsData() throws Exception {
        createUser("ANALIST", 201);

        MockHttpSession session = (MockHttpSession) mvc.perform(formLogin().user("testuser").password("Str0ng-pass"))
                .andExpect(authenticated().withRoles("ANALIST"))
                .andReturn().getRequest().getSession();

        mvc.perform(get("/api/v1/nodes").session(session)).andExpect(status().isOk());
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

    private void createUser(String role, int expectedStatus) throws Exception {
        mvc.perform(post("/api/v1/users").with(user("admin").roles("ADMIN"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(NEW_USER.formatted(role)))
                .andExpect(status().is(expectedStatus));
    }
}
