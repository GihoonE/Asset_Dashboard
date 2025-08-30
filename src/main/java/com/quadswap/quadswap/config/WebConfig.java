package com.quadswap.quadswap.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.*;

@Configuration
public class WebConfig implements WebMvcConfigurer {
    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
                .allowedOrigins("*")   // MVP 테스트 용도. 운영에서는 도메인 제한!
                .allowedMethods("GET","POST","PUT","DELETE","PATCH");
    }
}
