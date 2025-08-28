package com.quadswap.quadswap.entity;

import com.quadswap.quadswap.entity.base.BaseTimeEntity;
import com.quadswap.quadswap.entity.enums.ModerationActionType;
import jakarta.persistence.*;

@Entity
@Table(name = "moderation_actions")
public class ModerationAction extends BaseTimeEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="report_id")
    private Report report;

    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="moderator_id")
    private User moderator;

    @Enumerated(EnumType.STRING)
    @Column(nullable=false, length=24)
    private ModerationActionType action;

    @Lob
    private String notes;

    // getters/setters
}
