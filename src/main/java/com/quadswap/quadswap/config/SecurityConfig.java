package com.quadswap.quadswap.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class SecurityConfig {
    @Bean
    SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
        http
                .csrf(csrf -> csrf.disable()) // 개발용: CSRF 끔
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/api/**").permitAll()  // API는 열어두기(개발용)
                        .anyRequest().authenticated()
                )
                .httpBasic(Customizer.withDefaults())     // 필요시 Basic도 허용
                .formLogin(Customizer.withDefaults());
        return http.build();
    }
}