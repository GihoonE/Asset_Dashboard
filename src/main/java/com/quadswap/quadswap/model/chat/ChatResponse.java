package com.quadswap.quadswap.model.chat;

import java.time.Instant;

public record ChatResponse(
        Long id,
        Long listingId,
        Long buyerId,
        Long sellerId,
        Instant createdAt
) {}