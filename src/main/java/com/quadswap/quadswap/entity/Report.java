package com.quadswap.quadswap.entity;

import com.quadswap.quadswap.entity.base.BaseTimeEntity;
import com.quadswap.quadswap.entity.enums.ReportStatus;
import com.quadswap.quadswap.entity.enums.TargetType;
import jakarta.persistence.*;

@Entity
@Table(name = "reports")
public class Report extends BaseTimeEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="reporter_id", nullable=false)
    private User reporter;

    @Enumerated(EnumType.STRING)
    @Column(name="target_type", nullable=false, length=24)
    private TargetType targetType;

    @Column(name="target_id", nullable=false)
    private Long targetId;

    @Column(length=80)
    private String reason;

    @Lob
    private String details;

    @Enumerated(EnumType.STRING)
    @Column(nullable=false, length=16)
    private ReportStatus status = ReportStatus.OPEN;

    // getters/setters
}
