-- ===== Seed test data =====
-- 카테고리
INSERT INTO categories (id, parent_id, name) VALUES
                                                 (1, NULL, 'Electronics'),
                                                 (2, NULL, 'Furniture'),
                                                 (3, NULL, 'Books'),
                                                 (4, 1,    'Laptops'),
                                                 (5, 1,    'Phones');

-- 유저
INSERT INTO users (id, email, nickname, grad_year, status, created_at) VALUES
                                                                           (1, 'alice@example.com', 'Alice', 2026, 'ACTIVE', now()),
                                                                           (2, 'bob@example.com',   'Bob',   2027, 'ACTIVE', now()),
                                                                           (3, 'mod@example.com',   'Mod',   2025, 'ACTIVE', now()),
                                                                           (4, 'charlie@example.com','Charlie',2028,'ACTIVE', now());

-- 역할
INSERT INTO user_roles (user_id, role) VALUES
                                           (1, 'ROLE_USER'),
                                           (2, 'ROLE_USER'),
                                           (3, 'ROLE_ADMIN'),
                                           (4, 'ROLE_USER');

-- 블록(예시)
INSERT INTO blocks (id, blocker_id, blocked_id, created_at) VALUES
    (1, 2, 4, now());  -- Bob이 Charlie 차단

-- 리스팅
INSERT INTO listings (id, seller_id, category_id, title, description, price_cents, currency,
                      condition_label, pickup_place, pickup_slots, status, created_at)
VALUES
    (1, 1, 4, 'MacBook Pro 14" (2021)', 'M1 Pro, 16GB RAM, 512GB SSD', 120000, 'USD',
     'GOOD', 'Library Lobby', NULL, 'ACTIVE', now()),
    (2, 1, 2, 'IKEA Chair', 'Simple wooden chair, minor scratches', 3000, 'USD',
     'FAIR', 'Dorm A Entrance', NULL, 'ACTIVE', now());

-- 리스팅 이미지
INSERT INTO listing_images (id, listing_id, url, sort_order) VALUES
                                                                 (1, 1, 'https://cdn.example.com/img/macbook1.jpg', 0),
                                                                 (2, 1, 'https://cdn.example.com/img/macbook2.jpg', 1),
                                                                 (3, 2, 'https://cdn.example.com/img/chair1.jpg',   0);

-- 찜
INSERT INTO favorites (user_id, listing_id, created_at) VALUES
                                                            (2, 1, now()), -- Bob이 MacBook 찜
                                                            (4, 1, now()); -- Charlie도 MacBook 찜

-- 조회
INSERT INTO listing_views (id, listing_id, viewer_id, created_at) VALUES
                                                                      (1, 1, 2, now() - interval '10 minutes'),
                                                                      (2, 1, 4, now() - interval '5 minutes'),
                                                                      (3, 2, 2, now() - interval '2 minutes');

-- 채팅(한 게시글, buyer-seller 쌍당 1개)
INSERT INTO chats (id, listing_id, buyer_id, seller_id, created_at) VALUES
    (1, 1, 2, 1, now()); -- Bob(2) ↔ Alice(1), listing 1

-- 메시지(타임라인용)
INSERT INTO messages (id, chat_id, sender_id, body, images, created_at) VALUES
                                                                            (1, 1, 2, 'Hi, is this still available?', NULL, now() - interval '9 minutes'),
                                                                            (2, 1, 1, 'Yes, it is available!',       NULL, now() - interval '8 minutes'),
                                                                            (3, 1, 2, 'Can we meet today 7pm?',      NULL, now() - interval '7 minutes'),
                                                                            (4, 1, 1, 'Library lobby works for me.', NULL, now() - interval '6 minutes');

-- 신고(예: Bob이 IKEA Chair 신고)
INSERT INTO reports (id, reporter_id, target_type, target_id, reason, details, status, created_at) VALUES
    (1, 2, 'LISTING', 2, 'SPAM', 'Looks suspicious.', 'OPEN', now());

-- 모더레이션 액션(예: 관리자 경고)
INSERT INTO moderation_actions (id, report_id, moderator_id, action, notes, created_at) VALUES
    (1, 1, 3, 'WARN', 'Asked seller to clarify details.', now());

-- 알림
INSERT INTO notifications (id, user_id, type, payload, is_read, created_at) VALUES
                                                                                (1, 1, 'NEW_MESSAGE', '{"chatId":1,"fromUserId":2}', false, now()),
                                                                                (2, 2, 'REPORT_STATUS', '{"reportId":1,"status":"OPEN"}', false, now());

-- 이메일 검증 토큰
INSERT INTO email_verifications (id, email, token, expires_at, consumed_at) VALUES
                                                                                (1, 'alice@example.com', 'tok_alice_123', now() + interval '1 day', NULL),
                                                                                (2, 'bob@example.com',   'tok_bob_456',   now() + interval '1 day', NULL);

-- (선택) 시퀀스 포인터 맞추기: 명시적 id 사용 시 안전하게 올려둠
-- 실제 시퀀스 이름은 "<table>_<column>_seq" 형태 (대소문자 주의)
SELECT setval('categories_id_seq',       5, true);
SELECT setval('users_id_seq',            4, true);
SELECT setval('blocks_id_seq',           1, true);
SELECT setval('listings_id_seq',         2, true);
SELECT setval('listing_images_id_seq',   3, true);
SELECT setval('listing_views_id_seq',    3, true);
SELECT setval('chats_id_seq',            1, true);
SELECT setval('messages_id_seq',         4, true);
SELECT setval('reports_id_seq',          1, true);
SELECT setval('moderation_actions_id_seq',1, true);
SELECT setval('notifications_id_seq',    2, true);
SELECT setval('email_verifications_id_seq',2, true);
