package com.quadswap.quadswap.entity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

@Entity
@Table(name = "email_verifications")
@Getter
@Setter
public class EmailVerification {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable=false, length=255)
    private String email;

    @Column(nullable=false, length=128)
    private String token;

    @Column(name="expires_at", nullable=false)
    private Instant expiresAt;

    @Column(name="consumed_at")
    private Instant consumedAt;

    // getters/setters
}

