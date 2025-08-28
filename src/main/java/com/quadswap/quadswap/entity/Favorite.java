package com.quadswap.quadswap.entity;
import com.quadswap.quadswap.entity.base.BaseTimeEntity;
import jakarta.persistence.*;

@Entity
@Table(name = "favorites")
public class Favorite extends BaseTimeEntity {
    @EmbeddedId
    private FavoriteId id;

    @ManyToOne(fetch=FetchType.LAZY) @MapsId("userId") @JoinColumn(name="user_id")
    private User user;

    @ManyToOne(fetch=FetchType.LAZY) @MapsId("listingId") @JoinColumn(name="listing_id")
    private Listing listing;

    // getters/setters
}