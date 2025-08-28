package com.quadswap.quadswap.entity;

import com.quadswap.quadswap.entity.base.BaseTimeEntity;
import jakarta.persistence.*;

@Entity
@Table(name = "messages",
        indexes = @Index(name="idx_messages_chat_time", columnList="chat_id, created_at DESC"))
public class Message extends BaseTimeEntity {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="chat_id", nullable=false)
    private Chat chat;

    @ManyToOne(fetch=FetchType.LAZY) @JoinColumn(name="sender_id", nullable=false)
    private User sender;

    @Lob
    private String body;

    @Column(columnDefinition = "jsonb")
    private String images; // JSON 배열 문자열

    // getters/setters
}
