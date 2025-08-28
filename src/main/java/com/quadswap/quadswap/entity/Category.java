package com.quadswap.quadswap.entity;

import com.quadswap.quadswap.entity.base.BaseTimeEntity;
import jakarta.persistence.*;

@Entity
@Table(name = "categories")
public class Category extends BaseTimeEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "parent_id")
    private Category parent;

    @Column(nullable = false, length = 80)
    private String name;

    // getters/setters
}