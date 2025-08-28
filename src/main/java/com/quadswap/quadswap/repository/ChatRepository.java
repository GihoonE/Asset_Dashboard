package com.quadswap.quadswap.repository;

import com.quadswap.quadswap.entity.Chat;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ChatRepository extends JpaRepository<Chat, Long> {
    Optional<Chat> findByListingIdAndBuyerIdAndSellerId(Long listingId, Long buyerId, Long sellerId);
    List<Chat> findByBuyerIdOrSellerIdOrderByCreatedAtDesc(Long buyerId, Long sellerId);
}
