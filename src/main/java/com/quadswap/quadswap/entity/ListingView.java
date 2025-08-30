package com.quadswap.quadswap.entity;

import com.quadswap.quadswap.entity.base.BaseTimeEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "listing_views")
@Getter
@Setter
public class ListingView extends BaseTimeEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="listing_id", nullable=false)
    private Listing listing;

    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="viewer_id")
    private User viewer;

    // getters/setters
}

