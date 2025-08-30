package com.quadswap.quadswap.controller;

import com.quadswap.quadswap.model.ApiResponse;
import com.quadswap.quadswap.model.chat.*;
import com.quadswap.quadswap.service.ChatService;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/chats")
public class ChatController {
    private final ChatService chatService;
    public ChatController(ChatService chatService) { this.chatService = chatService; }

    @PostMapping
    public ApiResponse<ChatResponse> create(@RequestBody CreateChatRequest req) {
        return ApiResponse.ok(chatService.create(req));
    }

    @GetMapping("/me/{userId}")
    public ApiResponse<List<ChatResponse>> myChats(@PathVariable Long userId) {
        return ApiResponse.ok(chatService.myChats(userId));
    }
}