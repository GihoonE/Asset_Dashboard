package com.quadswap.quadswap.model.listing;

import java.time.Instant;
import java.util.List;

public record ListingResponse(
        Long id,
        String title,
        String description,
        Integer priceCents,
        String currency,
        String conditionLabel,
        String status,
        String sellerNickname,
        String pickupPlace,
        List<String> images,
        Instant createdAt,
        Long favorites
) {}