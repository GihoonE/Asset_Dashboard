use quadswap;

-- 1) 캠퍼스/건물/카테고리
create table campuses (
                          id bigserial primary key,
                          name varchar(120) not null,
                          country varchar(80),
                          locale varchar(16),
                          created_at timestamptz default now()
);

create table buildings (
                           id bigserial primary key,
                           campus_id bigint not null references campuses(id),
                           code varchar(64),
                           name varchar(120) not null
);

create table categories (
                            id bigserial primary key,
                            parent_id bigint references categories(id),
                            name varchar(80) not null
);

-- 2) 사용자/권한/차단
create table users (
                       id bigserial primary key,
                       email varchar(255) unique not null,
                       nickname varchar(80) not null,
                       campus_id bigint references campuses(id),
                       grad_year int,
                       status varchar(20) not null default 'ACTIVE', -- ACTIVE/BANNED/DELETED
                       created_at timestamptz default now()
);

create table user_roles (
                            user_id bigint not null references users(id) on delete cascade,
                            role varchar(32) not null, -- ROLE_USER / ROLE_ADMIN / ROLE_MOD
                            primary key (user_id, role)
);

create table blocks (
                        id bigserial primary key,
                        blocker_id bigint not null references users(id) on delete cascade,
                        blocked_id bigint not null references users(id) on delete cascade,
                        created_at timestamptz default now(),
                        unique (blocker_id, blocked_id)
);

-- 3) 게시/이미지/찜/조회
create table listings (
                          id bigserial primary key,
                          seller_id bigint not null references users(id),
                          campus_id bigint not null references campuses(id),
                          category_id bigint references categories(id),
                          title varchar(140) not null,
                          description text,
                          price_cents int not null,
                          currency char(3) not null default 'USD',
                          condition_label varchar(24), -- NEW/GOOD/FAIR ...
                          pickup_building_id bigint references buildings(id),
                          pickup_slots jsonb,          -- ex: [{"day":"Fri","start":"19:00","end":"21:00"}]
                          status varchar(16) not null default 'ACTIVE', -- ACTIVE/RESERVED/SOLD/HIDDEN
                          created_at timestamptz default now()
);

create table listing_images (
                                id bigserial primary key,
                                listing_id bigint not null references listings(id) on delete cascade,
                                url text not null,
                                sort_order int not null default 0
);

create table favorites (
                           user_id bigint not null references users(id) on delete cascade,
                           listing_id bigint not null references listings(id) on delete cascade,
                           created_at timestamptz default now(),
                           primary key (user_id, listing_id)
);

create table listing_views (
                               id bigserial primary key,
                               listing_id bigint not null references listings(id) on delete cascade,
                               viewer_id bigint references users(id),
                               created_at timestamptz default now()
);

-- 4) 채팅/메시지
create table chats (
                       id bigserial primary key,
                       listing_id bigint not null references listings(id),
                       buyer_id bigint not null references users(id),
                       seller_id bigint not null references users(id),
                       created_at timestamptz default now(),
                       unique (listing_id, buyer_id, seller_id) -- 한 게시글 쌍당 1채팅방
);

create table messages (
                          id bigserial primary key,
                          chat_id bigint not null references chats(id) on delete cascade,
                          sender_id bigint not null references users(id),
                          body text,
                          images jsonb,
                          created_at timestamptz default now()
);

-- 5) 신고/모더레이션
create table reports (
                         id bigserial primary key,
                         reporter_id bigint not null references users(id),
                         target_type varchar(24) not null, -- USER/LISTING/MESSAGE
                         target_id bigint not null,
                         reason varchar(80),
                         details text,
                         status varchar(16) not null default 'OPEN', -- OPEN/REVIEWING/RESOLVED/REJECTED
                         created_at timestamptz default now()
);

create table moderation_actions (
                                    id bigserial primary key,
                                    report_id bigint references reports(id),
                                    moderator_id bigint references users(id),
                                    action varchar(24) not null, -- HIDE_LISTING/WARN/ BAN_USER ...
                                    notes text,
                                    created_at timestamptz default now()
);

-- 6) 알림/이메일 검증
create table notifications (
                               id bigserial primary key,
                               user_id bigint not null references users(id) on delete cascade,
                               type varchar(32) not null,   -- NEW_MESSAGE/RESERVATION/REPORT_STATUS ...
                               payload jsonb,
                               is_read boolean default false,
                               created_at timestamptz default now()
);

create table email_verifications (
                                     id bigserial primary key,
                                     email varchar(255) not null,
                                     token varchar(128) not null,
                                     expires_at timestamptz not null,
                                     consumed_at timestamptz
);

-- 인덱스
create index idx_listings_campus_status on listings(campus_id, status);
create index idx_listings_title_trgm on listings using gin (title gin_trgm_ops);
create index idx_listings_category on listings(category_id);
create index idx_messages_chat_time on messages(chat_id, created_at desc);
create index idx_reports_status on reports(status);

이거 어디다가 입력해두냐