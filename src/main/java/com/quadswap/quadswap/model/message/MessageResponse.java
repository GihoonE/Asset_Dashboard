package com.quadswap.quadswap.model.message;

import java.time.Instant;

public record MessageResponse(
        Long id,
        Long chatId,
        Long senderId,
        String body,
        Instant createdAt
) {}