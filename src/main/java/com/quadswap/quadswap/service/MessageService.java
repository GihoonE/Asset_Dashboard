package com.quadswap.quadswap.service;

import com.quadswap.quadswap.entity.*;
import com.quadswap.quadswap.exception.NotFoundException;
import com.quadswap.quadswap.model.message.*;
import com.quadswap.quadswap.repository.*;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
@Transactional
public class MessageService {
    private final MessageRepository messageRepo;
    private final ChatRepository chatRepo;
    private final UserRepository userRepo;

    public MessageService(MessageRepository messageRepo, ChatRepository chatRepo, UserRepository userRepo) {
        this.messageRepo = messageRepo;
        this.chatRepo = chatRepo;
        this.userRepo = userRepo;
    }

    public MessageResponse send(CreateMessageRequest req) {
        Chat chat = chatRepo.findById(req.chatId()).orElseThrow(() -> new NotFoundException("chat not found"));
        User sender = userRepo.findById(req.senderId()).orElseThrow(() -> new NotFoundException("sender not found"));

        // 간단 검증: sender는 buyer 또는 seller여야 함
        if (!(sender.getId().equals(chat.getBuyer().getId()) || sender.getId().equals(chat.getSeller().getId()))) {
            throw new IllegalArgumentException("sender is not a participant of the chat");
        }

        Message m = new Message();
        m.setChat(chat);
        m.setSender(sender);
        m.setBody(req.body());
        messageRepo.save(m);

        return new MessageResponse(m.getId(), chat.getId(), sender.getId(), m.getBody(), m.getCreatedAt());
    }

    @Transactional(readOnly = true)
    public List<MessageResponse> timeline(Long chatId, int page, int size) {
        return messageRepo.findByChatIdOrderByCreatedAtDescIdDesc(chatId, PageRequest.of(page, size)).stream()
                .map(m -> new MessageResponse(m.getId(), m.getChat().getId(), m.getSender().getId(), m.getBody(), m.getCreatedAt()))
                .toList();
    }
}