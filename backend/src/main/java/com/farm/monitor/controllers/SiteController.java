package com.farm.monitor.controllers;

import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/** Адреса страниц Angular: при обновлении страницы браузер просит их у сервера, а маршруты знает только index.html. */
@Controller
public class SiteController {
    @GetMapping({"/login", "/buildings/{id}"})
    public String page() {
        return "forward:/index.html";
    }
}
