package com.quadswap.quadswap.service;

import com.quadswap.quadswap.entity.*;
import com.quadswap.quadswap.exception.NotFoundException;
import com.quadswap.quadswap.model.chat.*;
import com.quadswap.quadswap.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional
public class ChatService {
    private final ChatRepository chatRepo;
    private final ListingRepository listingRepo;
    private final UserRepository userRepo;

    public ChatService(ChatRepository chatRepo, ListingRepository listingRepo, UserRepository userRepo) {
        this.chatRepo = chatRepo;
        this.listingRepo = listingRepo;
        this.userRepo = userRepo;
    }

    public ChatResponse create(CreateChatRequest req) {
        Listing listing = listingRepo.findById(req.listingId()).orElseThrow(() -> new NotFoundException("listing not found"));
        User buyer = userRepo.findById(req.buyerId()).orElseThrow(() -> new NotFoundException("buyer not found"));
        User seller = userRepo.findById(req.sellerId()).orElseThrow(() -> new NotFoundException("seller not found"));

        Chat chat = chatRepo.findByListingIdAndBuyerIdAndSellerId(listing.getId(), buyer.getId(), seller.getId())
                .orElseGet(() -> {
                    Chat c = new Chat();
                    c.setListing(listing);
                    c.setBuyer(buyer);
                    c.setSeller(seller);
                    return chatRepo.save(c);
                });

        return new ChatResponse(chat.getId(), chat.getListing().getId(), chat.getBuyer().getId(), chat.getSeller().getId(), chat.getCreatedAt());
    }

    @Transactional(readOnly = true)
    public List<ChatResponse> myChats(Long userId) {
        return chatRepo.findByBuyerIdOrSellerIdOrderByCreatedAtDesc(userId, userId).stream()
                .map(c -> new ChatResponse(c.getId(), c.getListing().getId(), c.getBuyer().getId(), c.getSeller().getId(), c.getCreatedAt()))
                .toList();
    }
}