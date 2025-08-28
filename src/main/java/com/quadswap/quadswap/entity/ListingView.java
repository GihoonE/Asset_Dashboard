package com.quadswap.quadswap.entity;

import com.quadswap.quadswap.entity.base.BaseTimeEntity;
import jakarta.persistence.*;

@Entity
@Table(name = "listing_views")
public class ListingView extends BaseTimeEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="listing_id", nullable=false)
    private Listing listing;

    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="viewer_id")
    private User viewer;

    // getters/setters
}

