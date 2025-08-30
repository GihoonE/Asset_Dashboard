package com.quadswap.quadswap.controller;

import com.quadswap.quadswap.model.ApiResponse;
import com.quadswap.quadswap.model.message.*;
import com.quadswap.quadswap.service.MessageService;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/messages")
public class MessageController {
    private final MessageService messageService;
    public MessageController(MessageService messageService) { this.messageService = messageService; }

    @PostMapping
    public ApiResponse<MessageResponse> send(@RequestBody CreateMessageRequest req) {
        return ApiResponse.ok(messageService.send(req));
    }

    @GetMapping("/chat/{chatId}")
    public ApiResponse<List<MessageResponse>> timeline(@PathVariable Long chatId,
                                                       @RequestParam(defaultValue="0") int page,
                                                       @RequestParam(defaultValue="20") int size) {
        return ApiResponse.ok(messageService.timeline(chatId, page, size));
    }
}