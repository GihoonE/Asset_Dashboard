package com.quadswap.quadswap.entity;

import java.util.Set;

import com.quadswap.quadswap.entity.base.BaseTimeEntity;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

@Entity
@Table(name = "blocks",
        uniqueConstraints = @UniqueConstraint(columnNames = {"blocker_id","blocked_id"}))
@Getter
@Setter
public class Block extends BaseTimeEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="blocker_id", nullable=false)
    private User blocker;

    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="blocked_id", nullable=false)
    private User blocked;

    // (DDL 주석에 있던) 정지 사유는 컬럼 추가하면 됨: @Column private String description;

    // getters/setters
}