package com.quadswap.quadswap.entity;

// com/quadswap/entity/Chat.java
import com.quadswap.quadswap.entity.base.BaseTimeEntity;
import jakarta.persistence.*;

@Entity
@Table(name = "chats",
        uniqueConstraints = @UniqueConstraint(columnNames = {"listing_id","buyer_id","seller_id"}))
public class Chat extends BaseTimeEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="listing_id", nullable=false)
    private Listing listing;

    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="buyer_id", nullable=false)
    private User buyer;

    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="seller_id", nullable=false)
    private User seller;

    // getters/setters
}
