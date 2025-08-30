package com.quadswap.quadswap.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "listing_images")
@Getter
@Setter
public class ListingImage {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="listing_id", nullable=false)
    private Listing listing;

    @Column(nullable=false, columnDefinition = "text")
    private String url;

    @Column(name="sort_order", nullable=false)
    private Integer sortOrder = 0;

    // getters/setters
}
