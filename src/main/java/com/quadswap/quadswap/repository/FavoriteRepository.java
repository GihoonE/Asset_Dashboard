package com.quadswap.quadswap.repository;


import com.quadswap.quadswap.entity.Favorite;
import com.quadswap.quadswap.entity.FavoriteId;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface FavoriteRepository extends JpaRepository<Favorite, FavoriteId> {
    long countByIdListingId(Long listingId);
    List<Favorite> findByIdUserId(Long userId);
}
