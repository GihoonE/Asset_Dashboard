package com.quadswap.quadswap.repository;

import com.quadswap.quadswap.entity.Message;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface MessageRepository extends JpaRepository<Message, Long> {
    List<Message> findByChatIdOrderByCreatedAtDescIdDesc(Long chatId, Pageable pageable);
}

