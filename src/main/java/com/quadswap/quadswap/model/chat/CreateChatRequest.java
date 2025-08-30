package com.quadswap.quadswap.model.chat;

import java.time.Instant;

public record CreateChatRequest(
        Long listingId,
        Long buyerId,
        Long sellerId
) {}
