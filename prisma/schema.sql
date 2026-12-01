-- 2026 初始化基线（与 prisma/migrations/20261201054502_init/migration.sql 保持一致）

-- 创建 ActivityStatus 枚举类型
CREATE TYPE "ActivityStatus" AS ENUM ('OPEN', 'MATCHED', 'REVEALED');

-- 创建 Activity 表
CREATE TABLE "Activity" (
    "id" TEXT NOT NULL, -- 对应 Invite Key（24 位 CSPRNG 字母数字，应用层生成）
    "adminKey" TEXT NOT NULL, -- 管理 Key（24 位 CSPRNG 字母数字，应用层生成）
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" "ActivityStatus" NOT NULL DEFAULT 'OPEN', -- 活动状态: OPEN-报名中, MATCHED-已抽选, REVEALED-已揭晓
    "deadline" TIMESTAMP(3) NOT NULL,
    "scrubbedAt" TIMESTAMP(3), -- 敏感信息清除时间（非空即冻结写操作）
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Activity_pkey" PRIMARY KEY ("id")
);

-- 创建 Participant 表
CREATE TABLE "Participant" (
    "id" TEXT NOT NULL, -- 对应 Participant Key（24 位 CSPRNG 字母数字，应用层生成）
    "activityId" TEXT NOT NULL,
    "nickname" TEXT NOT NULL, -- 昵称

    -- 敏感信息（写入前应用层加密；擦除后物理置 null）
    "realName" TEXT, -- 真实姓名（加密，擦除后置 null）
    "socialAccount" TEXT, -- 社交账号（擦除时一并物理置 null）
    "phone" TEXT, -- 手机号（加密，擦除后置 null）
    "address" TEXT, -- 地址（加密，擦除后置 null）

    "noteToSanta" TEXT NOT NULL, -- 给送礼人的备注（愿望清单、偏好等）
    "noteToTarget" TEXT, -- 给收礼人的祝福语（报名选填，MATCHED 阶段可改）

    -- 档位 A：纯状态打卡
    "sentAt" TIMESTAMP(3), -- 我已寄出时间
    "receivedAt" TIMESTAMP(3), -- 我已收到时间

    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "targetId" TEXT, -- 我要送给谁（Self-relation ID）

    CONSTRAINT "Participant_pkey" PRIMARY KEY ("id")
);

-- 创建索引
CREATE UNIQUE INDEX "Activity_adminKey_key" ON "Activity"("adminKey");
CREATE UNIQUE INDEX "Participant_targetId_key" ON "Participant"("targetId");
CREATE INDEX "Participant_activityId_idx" ON "Participant"("activityId");

-- 创建唯一约束：保证同房间内昵称唯一
CREATE UNIQUE INDEX "Participant_activityId_nickname_key" ON "Participant"("activityId", "nickname");

-- 添加外键约束
ALTER TABLE "Participant" ADD CONSTRAINT "Participant_targetId_fkey" FOREIGN KEY ("targetId") REFERENCES "Participant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Participant" ADD CONSTRAINT "Participant_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "Activity"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 添加注释说明
COMMENT ON COLUMN "Activity"."id" IS '对应 Invite Key（24 位 CSPRNG 字母数字，应用层生成）';
COMMENT ON COLUMN "Activity"."adminKey" IS '管理 Key（24 位 CSPRNG 字母数字，应用层生成）';
COMMENT ON COLUMN "Activity"."status" IS '活动状态: OPEN-报名中, MATCHED-已抽选, REVEALED-已揭晓';
COMMENT ON COLUMN "Activity"."scrubbedAt" IS '敏感信息清除时间（非空即冻结写操作）';

COMMENT ON COLUMN "Participant"."id" IS '对应 Participant Key（24 位 CSPRNG 字母数字，应用层生成）';
COMMENT ON COLUMN "Participant"."nickname" IS '昵称';
COMMENT ON COLUMN "Participant"."realName" IS '真实姓名（加密，擦除后置 null）';
COMMENT ON COLUMN "Participant"."socialAccount" IS '社交账号（擦除时一并物理置 null）';
COMMENT ON COLUMN "Participant"."phone" IS '手机号（加密，擦除后置 null）';
COMMENT ON COLUMN "Participant"."address" IS '地址（加密，擦除后置 null）';
COMMENT ON COLUMN "Participant"."noteToSanta" IS '给送礼人的备注（愿望清单、偏好等）';
COMMENT ON COLUMN "Participant"."noteToTarget" IS '给收礼人的祝福语（报名选填，MATCHED 阶段可改）';
COMMENT ON COLUMN "Participant"."sentAt" IS '我已寄出时间';
COMMENT ON COLUMN "Participant"."receivedAt" IS '我已收到时间';
COMMENT ON COLUMN "Participant"."targetId" IS '我要送给谁（Self-relation ID）';
