// com/quadswap/entity/base/BaseTimeEntity.java
package com.quadswap.quadswap.entity.base;

import jakarta.persistence.Column;
import jakarta.persistence.MappedSuperclass;
import jakarta.persistence.PrePersist;
import java.time.Instant;

@MappedSuperclass
public abstract class BaseTimeEntity {
    @Column(name = "created_at", nullable = false)
    protected Instant createdAt;

    @PrePersist
    protected void onCreate() {
        if (createdAt == null) createdAt = Instant.now();
    }
    public Instant getCreatedAt() { return createdAt; }
}
