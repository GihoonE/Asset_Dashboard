package com.quadswap.quadswap.entity;

import com.quadswap.quadswap.entity.base.BaseTimeEntity;
import com.quadswap.quadswap.entity.enums.ConditionLabel;
import com.quadswap.quadswap.entity.enums.ListingStatus;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "listings")
@Getter
@Setter
public class Listing extends BaseTimeEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="seller_id", nullable=false)
    private User seller;

    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="category_id")
    private Category category;

    @Column(nullable=false, length=140)
    private String title;

    @Column(name = "description", columnDefinition = "text")
    private String description;

    @Column(nullable=false)
    private Integer priceCents;

    @Column(nullable=false, length=3)
    private String currency = "USD";

    @Enumerated(EnumType.STRING)
    @Column(name="condition_label", length=24)
    private ConditionLabel conditionLabel;

    @Column(name="pickup_place")
    private String pickupPlace;

    // jsonb → 간단히 String으로. 필요 시 Map으로 바꾸고 Hibernate-Types 사용
    @Column(name="pickup_slots", columnDefinition = "jsonb")
    private String pickupSlots;

    @Enumerated(EnumType.STRING)
    @Column(nullable=false, length=16)
    private ListingStatus status = ListingStatus.ACTIVE;

    @OneToMany(mappedBy = "listing", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<ListingImage> images = new ArrayList<>();

    // getters/setters
}

