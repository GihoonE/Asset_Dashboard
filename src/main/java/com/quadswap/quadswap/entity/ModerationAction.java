package com.quadswap.quadswap.entity;

import com.quadswap.quadswap.entity.base.BaseTimeEntity;
import com.quadswap.quadswap.entity.enums.ModerationActionType;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "moderation_actions")
@Getter
@Setter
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

    @Column(name = "notes", columnDefinition = "text")
    private String notes;

    // getters/setters
}
