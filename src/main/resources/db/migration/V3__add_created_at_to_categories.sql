-- 1) 컬럼 추가
ALTER TABLE categories
    ADD COLUMN created_at TIMESTAMPTZ;

-- 2) 기존 행 백필
UPDATE categories
SET created_at = now()
WHERE created_at IS NULL;

-- 3) 제약 강화 + 기본값
ALTER TABLE categories
    ALTER COLUMN created_at SET NOT NULL,
    ALTER COLUMN created_at SET DEFAULT now();
