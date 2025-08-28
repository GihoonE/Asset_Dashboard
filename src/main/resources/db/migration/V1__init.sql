-- Postgres 전용: 제목 유사검색용 나중에 추가
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1) 카테고리 (트리 구조)
CREATE TABLE categories (
                            id BIGSERIAL PRIMARY KEY,
                            parent_id BIGINT REFERENCES categories(id) ON DELETE SET NULL,
                            name VARCHAR(80) NOT NULL
);

-- 2) 사용자 / 권한 / 차단
CREATE TABLE users (
                       id BIGSERIAL PRIMARY KEY,
                       email VARCHAR(255) UNIQUE NOT NULL,
                       nickname VARCHAR(80) NOT NULL,
                       grad_year INT,
                       status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE', -- ACTIVE/BANNED/DELETED
                       created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE user_roles (
                            user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                            role VARCHAR(32) NOT NULL, -- ROLE_USER / ROLE_ADMIN / ROLE_MOD
                            PRIMARY KEY (user_id, role)
);

CREATE TABLE blocks (
                        id BIGSERIAL PRIMARY KEY,
                        blocker_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                        blocked_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
--                         정지 사유 description column도 추가
                        created_at TIMESTAMPTZ DEFAULT now(),
                        UNIQUE (blocker_id, blocked_id)
);

-- 3) 게시 / 이미지 / 찜 / 조회
CREATE TABLE listings (
                          id BIGSERIAL PRIMARY KEY,
                          seller_id BIGINT NOT NULL REFERENCES users(id),
                          category_id BIGINT REFERENCES categories(id),
                          title VARCHAR(140) NOT NULL,
                          description TEXT,
                          price_cents INT NOT NULL,
                          currency CHAR(3) NOT NULL DEFAULT 'USD',
                          condition_label VARCHAR(24),             -- NEW/GOOD/FAIR ...
                          pickup_place TEXT,                       -- 자유형식 위치(캠퍼스/건물 제거)
                          pickup_slots JSONB,                      -- 시간은 유저들끼리 조율하는거라 필요없을듯
                          status VARCHAR(16) NOT NULL DEFAULT 'ACTIVE', -- ACTIVE/RESERVED/SOLD/HIDDEN
                          created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE listing_images (
                                id BIGSERIAL PRIMARY KEY,
                                listing_id BIGINT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
                                url TEXT NOT NULL,
                                sort_order INT NOT NULL DEFAULT 0
);

CREATE TABLE favorites (
                           user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                           listing_id BIGINT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
                           created_at TIMESTAMPTZ DEFAULT now(),
                           PRIMARY KEY (user_id, listing_id)
);

CREATE TABLE listing_views (
                               id BIGSERIAL PRIMARY KEY,
                               listing_id BIGINT NOT NULL REFERENCES listings(id) ON DELETE CASCADE,
                               viewer_id BIGINT REFERENCES users(id),
                               created_at TIMESTAMPTZ DEFAULT now()
);

-- 4) 채팅 / 메시지
CREATE TABLE chats (
                       id BIGSERIAL PRIMARY KEY,
                       listing_id BIGINT NOT NULL REFERENCES listings(id),
                       buyer_id BIGINT NOT NULL REFERENCES users(id),
                       seller_id BIGINT NOT NULL REFERENCES users(id),
                       created_at TIMESTAMPTZ DEFAULT now(),
                       UNIQUE (listing_id, buyer_id, seller_id) -- 한 게시글 쌍당 1채팅방
);

CREATE TABLE messages (
                          id BIGSERIAL PRIMARY KEY,
                          chat_id BIGINT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
                          sender_id BIGINT NOT NULL REFERENCES users(id),
                          body TEXT,
                          images JSONB,
                          created_at TIMESTAMPTZ DEFAULT now()
);

-- 5) 신고 / 모더레이션
CREATE TABLE reports (
                         id BIGSERIAL PRIMARY KEY,
                         reporter_id BIGINT NOT NULL REFERENCES users(id),
                         target_type VARCHAR(24) NOT NULL,  -- USER/LISTING/MESSAGE
                         target_id BIGINT NOT NULL,
                         reason VARCHAR(80),
                         details TEXT,
                         status VARCHAR(16) NOT NULL DEFAULT 'OPEN', -- OPEN/REVIEWING/RESOLVED/REJECTED
                         created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE moderation_actions (
                                    id BIGSERIAL PRIMARY KEY,
                                    report_id BIGINT REFERENCES reports(id) ON DELETE SET NULL,
                                    moderator_id BIGINT REFERENCES users(id),
                                    action VARCHAR(24) NOT NULL, -- HIDE_LISTING/WARN/BAN_USER ...
                                    notes TEXT,
                                    created_at TIMESTAMPTZ DEFAULT now()
);

-- 6) 알림 / 이메일 검증
CREATE TABLE notifications (
                               id BIGSERIAL PRIMARY KEY,
                               user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                               type VARCHAR(32) NOT NULL,  -- NEW_MESSAGE/RESERVATION/REPORT_STATUS ...
                               payload JSONB,
                               is_read BOOLEAN DEFAULT FALSE,
                               created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE email_verifications (
                                     id BIGSERIAL PRIMARY KEY,
                                     email VARCHAR(255) NOT NULL,
                                     token VARCHAR(128) NOT NULL,
                                     expires_at TIMESTAMPTZ NOT NULL,
                                     consumed_at TIMESTAMPTZ
);

-- 인덱스 (캠퍼스 관련 인덱스 제거)
CREATE INDEX idx_listings_status ON listings(status);
CREATE INDEX idx_listings_category ON listings(category_id);
CREATE INDEX idx_listings_title_trgm ON listings USING gin (title gin_trgm_ops);
CREATE INDEX idx_messages_chat_time ON messages(chat_id, created_at DESC);
CREATE INDEX idx_reports_status ON reports(status);
