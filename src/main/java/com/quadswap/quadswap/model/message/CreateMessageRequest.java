package com.quadswap.quadswap.model.message;

public record CreateMessageRequest(
        Long chatId,
        Long senderId,
        String body
        // images는 MVP에선 생략/나중에 추가
) {}