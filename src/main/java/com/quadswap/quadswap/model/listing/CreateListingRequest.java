package com.quadswap.quadswap.model.listing;

public record CreateListingRequest(
        Long sellerId,
        Long categoryId,
        String title,
        String description,
        Integer priceCents,
        String currency,
        String conditionLabel, // "NEW","GOOD","FAIR"
        String pickupPlace
) {}