-- CHAR(3) → VARCHAR(3)로 변경
ALTER TABLE listings
    ALTER COLUMN currency TYPE VARCHAR(3) USING btrim(currency);

-- 기본값/NOT NULL 재확인(이미 있으면 생략 가능)
ALTER TABLE listings
    ALTER COLUMN currency SET DEFAULT 'USD',
    ALTER COLUMN currency SET NOT NULL;
