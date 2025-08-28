package com.quadswap.quadswap.repository;

import com.quadswap.quadswap.entity.Listing;
import com.quadswap.quadswap.entity.enums.ListingStatus;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface ListingRepository extends JpaRepository<Listing, Long> {
    Page<Listing> findByStatusOrderByCreatedAtDesc(ListingStatus status, Pageable pageable);
}
