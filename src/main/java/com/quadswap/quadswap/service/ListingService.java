package com.quadswap.quadswap.service;


import com.quadswap.quadswap.entity.*;
import com.quadswap.quadswap.entity.enums.*;
import com.quadswap.quadswap.exception.NotFoundException;
import com.quadswap.quadswap.model.listing.*;
import com.quadswap.quadswap.repository.*;
import org.springframework.data.domain.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

@Service
@Transactional
public class ListingService {
    private final ListingRepository listingRepo;
    private final UserRepository userRepo;
    private final CategoryRepository categoryRepo;
    private final ListingImageRepository imageRepo;
    private final FavoriteRepository favoriteRepo;

    public ListingService(ListingRepository listingRepo, UserRepository userRepo,
                          CategoryRepository categoryRepo, ListingImageRepository imageRepo,
                          FavoriteRepository favoriteRepo) {
        this.listingRepo = listingRepo;
        this.userRepo = userRepo;
        this.categoryRepo = categoryRepo;
        this.imageRepo = imageRepo;
        this.favoriteRepo = favoriteRepo;
    }

    public ListingResponse create(CreateListingRequest req) {
        User seller = userRepo.findById(req.sellerId()).orElseThrow(() -> new NotFoundException("seller not found"));
        Category category = req.categoryId()==null ? null :
                categoryRepo.findById(req.categoryId()).orElseThrow(() -> new NotFoundException("category not found"));

        Listing l = new Listing();
        l.setSeller(seller);
        l.setCategory(category);
        l.setTitle(req.title());
        l.setDescription(req.description());
        l.setPriceCents(req.priceCents());
        l.setCurrency(Optional.ofNullable(req.currency()).orElse("USD"));
        if (req.conditionLabel()!=null) {
            l.setConditionLabel(ConditionLabel.valueOf(req.conditionLabel()));
        }
        l.setPickupPlace(req.pickupPlace());
        l.setStatus(ListingStatus.ACTIVE);
        listingRepo.save(l);

        return toResponse(l, 0L, List.of());
    }

    @Transactional(readOnly = true)
    public Page<ListingResponse> list(int page, int size) {
        Page<Listing> p = listingRepo.findByStatusOrderByCreatedAtDesc(ListingStatus.ACTIVE, PageRequest.of(page, size));
        return p.map(l -> {
            List<ListingImage> imgs = imageRepo.findByListingIdOrderBySortOrderAsc(l.getId());
            long favCount = favoriteRepo.countByIdListingId(l.getId());
            return toResponse(l, favCount, imgs.stream().map(ListingImage::getUrl).toList());
        });
    }

    @Transactional(readOnly = true)
    public ListingResponse get(Long id) {
        Listing l = listingRepo.findById(id).orElseThrow(() -> new NotFoundException("listing not found"));
        List<ListingImage> imgs = imageRepo.findByListingIdOrderBySortOrderAsc(id);
        long favCount = favoriteRepo.countByIdListingId(id);
        return toResponse(l, favCount, imgs.stream().map(ListingImage::getUrl).toList());
    }

    private ListingResponse toResponse(Listing l, Long favCount, List<String> images) {
        return new ListingResponse(
                l.getId(),
                l.getTitle(),
                l.getDescription(),
                l.getPriceCents(),
                l.getCurrency(),
                l.getConditionLabel()==null ? null : l.getConditionLabel().name(),
                l.getStatus().name(),
                l.getSeller().getNickname(),
                l.getPickupPlace(),
                images,
                l.getCreatedAt(),
                favCount
        );
    }
}