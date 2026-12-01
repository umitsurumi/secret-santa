# Secret Santa 2026 优化与演进方案（已定案）

> 基于 2025 第一届代码现状梳理，并经 2026-12-01 Grill 讨论全部敲定。本文档作为 2026 第二届改造的单一事实来源（Spec）。

---

## 0. 全局前提与定案总览

- **部署形态**：Vercel + 托管 Postgres（Neon / Supabase 等 Serverless 环境），**不引入 Redis**，不做脆弱的 Serverless 内存限流。
- **数据库基线**：全新空库部署，重置并重建干净的 `prisma/migrations` 基线，不再兼容旧版 `wishes`/`thanks` 表结构；同步更新 `prisma/schema.sql` 保持一致。
- **范围取舍**：
  - ✅ **纳入**：清单一全部 Bug 修复、安全底线加固、方案 A 凭证与本机缓存、敏感信息物理擦除（保留纪念）+ Vercel Cron 30 天兜底、抽选后修改祝福语、档位 A 纯状态打卡、顺手度与工程打磨、依赖安全补丁检查。
  - ❌ **不纳入**：排除配对规则（3.1）——保留纯随机单一大环，保持随机乐趣；快递/物流 API 对接与单号采集——采用纯状态打卡避免外部依赖与揽收城市剧透。

---

## 一、重启前修复的 Bug（全部纳入）

### 1.1 数据库 Migration 与 `schema.prisma` 对齐 ✅
- **现状**：旧 `prisma/migrations` 字段为 `wishes` / `thanks` + `Participant.createdAt`，与现行 `prisma/schema.prisma`（`noteToSanta` / `noteToTarget`、无 `createdAt`）及 `prisma/schema.sql` 脱节。
- **定案**：基于最终 2026 Schema 重置并生成干净的初始化 migration，同时同步更新 `prisma/schema.sql`。

### 1.2 Key 前缀统一 & 输入规范化 ✅
- **现状**：
  - `app/api/activities/[id]/match/route.ts` 未对 `id` 和 `adminKey` 调用 `removeKeyPrefix()`。
  - `app/api/participants/route.ts` 未对 `activityId` 调用 `removeKeyPrefix()`。
  - `app/join/page.tsx` 输入框有 `uppercase` 样式，误导大小写敏感的 Key 核对。
  - `app/host/[id]/dashboard/page.tsx` 无 Key 输入页 placeholder 误写为 `sk_...` 且未做 `trim()`/去前缀。
- **定案**：所有前后端 Key/ID 入口统一执行 `trim()` + `removeKeyPrefix()`；移除 `uppercase` 误导样式；统一提示前缀为 `adm_` / `inv_` / `par_`。

### 1.3 跨时区截止时间偏移 & 动态年份 ✅
- **现状**：`app/create/page.tsx` 默认活动名写死 `"2025 圣诞派对"`；`<input type="datetime-local">` 无时区字符串直接传给后端，在 UTC 服务器（Vercel）解析会偏移 8 小时。
- **定案**：默认主题按当前年份动态生成（`${new Date().getFullYear()} 圣诞派对`）；所有截止时间在前端提交前统一转换为 ISO 8601 UTC 字符串（`new Date(value).toISOString()`）。

### 1.4 报名页前置状态拦截 & 表单布局修复 ✅
- **现状**：直接访问 `/join/[id]` 时，若活动不存在、已停止报名、已过期或已擦除，页面仍渲染完整表单直到提交才报错；昵称区 `grid-cols-4` + `col-span-3` 导致右侧留白 1/4。
- **定案**：加载活动信息后立即校验活动存在性、状态、`scrubbedAt` 和 `deadline`，不可报名时直接展示对应提示页；表单改为满宽布局。

### 1.5 修改资料接口必填与边界校验 ✅
- **现状**：`PUT /api/participants/[id]`（`app/api/participants/[id]/route.ts`）缺少必填字段与空值校验。
- **定案**：补齐与报名一致的 `trim()` 与必填校验（`nickname`、`realName`、`phone`、`address`、`noteToSanta` 不可为空）；`deadline` 到期后但在房主抽选前（`status === "OPEN"` 且未擦除）仍允许已报名玩家修正资料，仅禁止新玩家报名。

### 1.6 票根页稳定性与徽章替换 ✅
- **现状**：`app/join/success/page.tsx` 渲染期调用 `Math.random()` 导致票根编号随重渲染跳变及 Hydration 风险；右上角为写死的 CSS 假二维码。
- **定案**：票根编号改为基于 `participantKey` 的确定性派生值；假二维码替换为纯本地圣诞邮戳/礼盒徽章（零新依赖，且不将 Key 编码进易被拍到的二维码）。

### 1.7 移除全部外部静态资源依赖 ✅
- **现状**：`dashboard/page.tsx` 引用 `unpkg.com` SVG（且 `<img>` 无法继承颜色类）；`reveal/[id]/page.tsx` 与 `join/success/page.tsx` 外链 `images.unsplash.com` 与 `www.transparenttextures.com`。
- **定案**：全部替换为 `lucide-react` 图标组件与本地纯 CSS 渐变/纹理，适配国内网络与微信内置浏览器。

---

## 二、隐私、安全与数据生命周期（全部定案）

### 2.1 高熵凭证与加解密规范 ✅
- **凭证生成**：`Activity.id`（Invite Key）、`adminKey`、`Participant.id`（Participant Key）统一改用 `crypto.randomInt` 生成 **24 位 `[A-Za-z0-9]`** 高熵随机串（~143-bit 熵，不含 `-`/`_` 方便微信内双击整段选中复制）。
- **加密与比对**：
  - `lib/encryption.ts` 改用 AES-256-GCM 标准 **12 字节 IV**，并将 `ENCRYPTION_KEY` 校验改为懒加载校验（避免无环境变量构建阶段报错）。
  - 服务端密钥校验统一使用 `crypto.timingSafeEqual`。
  - 依靠 143-bit 高熵凭证防止撞库，不引入 Redis 或不可靠的 Serverless 内存限流。

### 2.2 方案 A：API Header 鉴权 + URL 敏感参数擦除 + 本机多身份缓存 ✅
- **后端鉴权**：所有鉴权接口统一改用 HTTP Header（`X-Admin-Key` / `X-Participant-Key`），不再通过 URL Query 参数传递敏感 Key。
- **前端路由与地址栏擦除**：
  - 玩家结果页新增干净路径 `/reveal/view`（从本地存储读取当前 Key 并通过 Header 请求接口）。
  - 保留 `/reveal/[key]` 作为兼容一次性中转入口，读入 Key 存入本机后立即 `router.replace('/reveal/view')` 擦除地址栏。
  - 房主后台 `/host/[id]/dashboard` 从 URL 读入 `adminKey` 后同理存入本地并立即 `router.replace('/host/[id]/dashboard')` 擦除地址栏参数。
- **本机多身份缓存**：
  - `localStorage` 分别维护「本机管理的活动列表」与「本机报名的票根列表」（支持同一设备既当房主又当玩家，以及多活动记录）。
  - 首页、`/host`、`/reveal` 展示快捷进入卡片，每条记录均支持「从本机移除」（仅清本地存储，不影响服务端）。

### 2.3 抽选事务安全 & 响应最小化 & 真防剧透 ✅
- **匹配事务**：`lib/matching.ts` 保持纯随机单一大环，改用 `crypto.randomInt()` 洗牌；将活动状态校验（`OPEN` 且未擦除）、读取参与者列表、写入 `targetId` 与更新状态为 `MATCHED` 全部纳入同一 `$transaction`。
- **响应最小化**：移除 `app/api/reveal/route.ts` 在 `REVEALED` 阶段返回的冗余字段 `sender.noteToSanta`。
- **房主真防剧透**：将匹配关系（`A -> B`）从房主默认轮询接口 `GET /api/activities` 中剥离；房主在「结果」Tab 主动解锁查看时，再调用独立按需接口（如 `GET /api/activities/[id]/matches`）拉取。

### 2.4 敏感信息物理擦除（保留纪念）+ Vercel Cron 30 天兜底 ✅
- **擦除字段范围**：
  - 数据库中将 `Participant.realName`、`phone`、`address`、`socialAccount` 设为可空（`String?`），擦除时**物理置 `null`**（连密文都不再留存）。
  - **保留作纪念**：活动名称/描述、参与者 `nickname`、匹配关系、`noteToSanta`（愿望清单）、`noteToTarget`（圣诞祝福语）与打卡时间戳。
- **状态与冻结规则**：
  - `Activity` 新增 `scrubbedAt: DateTime?` 字段（保留原 `status` 枚举上下文）。
  - **触发方式**：房主后台在**任意阶段**（`OPEN` / `MATCHED` / `REVEALED`）均可手动触发，需在确认弹窗中**二次输入活动名称（或「确认清除」）**防误触。
  - **擦除后行为**：
    - 立即冻结所有写操作（禁止新报名、改资料、改祝福语、开始抽选、发货/收货打卡）；原收货信息区统一展示「🔒 敏感信息已清除」。
    - `REVEALED` 后擦除：玩家仍可浏览完整纪念页（送礼对象与愿望 + 神秘圣诞老人与祝福语，无任何联系方式与地址）。
    - `MATCHED` 时提前擦除：地址已清空，但仍保留房主最后点一次「公开送礼人」的能力，以便公开祝福语留念。
    - `OPEN` 时擦除：活动即刻终止归档，不可再报名或抽选。
- **Vercel Cron 自动兜底**：
  - 新增 `vercel.json`（每日定时触发一次，适配 Vercel Hobby 免费档）与 `/api/cron/scrub` 接口（使用环境变量 `CRON_SECRET` 的 `Authorization: Bearer` 鉴权，同步补充到 `env.example`）。
  - 自动筛选 `scrubbedAt IS NULL` 且 `deadline` 已过去 **30 天**的活动，执行同一套敏感信息擦除逻辑。
- **对外文案同步**：更新首页、`README.md` 与 `docs/activity-guide.md`，使“清除姓名、电话、地址、社交账号等敏感信息，仅保留祝福留念（且 30 天后自动兜底清理）”的表述与实际行为完全一致。

---

## 三、第二届实用功能与体验升级

### 3.1 排除配对规则（Exclusions） ❌ 不纳入
- **定案**：放弃排除配对规则，保留纯随机单一大环抽选。

### 3.2 抽选后补充/修改给收礼人的祝福语（`noteToTarget`） ✅
- 报名页（`/join/[id]`）明确将「给收礼人的祝福语」标注为**选填**，提示“可先留空，抽选知道送给谁后再写”。
- `MATCHED` 阶段（且活动未擦除）在结果页（`/reveal/view`）提供「写给 TA 的圣诞祝福」编辑与保存区（独立接口或扩展 `PATCH /api/participants/me` 走 `X-Participant-Key`）。
- 进入 `REVEALED` 公开后（或活动已擦除后）锁定为只读。

### 3.3 发货与收货进度打卡（档位 A：纯状态打卡） ✅
- **原则**：不对接任何快递/物流 API，不采集快递单号。
- **数据字段**：`Participant` 新增 `sentAt: DateTime?`（我已寄出）与 `receivedAt: DateTime?`（我已收到）。
- **玩家侧交互**（`MATCHED` 与 `REVEALED` 阶段且未擦除时可用）：
  - 送礼人在送礼目标卡片中可点击「我已寄出礼物」（支持误点撤销置回 `null`）。
  - 收礼人可见「神秘圣诞老人发货状态：准备中 / 已寄出 🎁」（不暴露身份），并可点击「我已收到礼物」（支持误点撤销；即使对方未点已寄出也可直接标记已收到）。
- **房主后台视角（防剧透）**：
  - 顶部展示总体进度（如 `已寄出 5/8 · 已收到 2/8`）。
  - 参与者列表每行展示该成员的「寄出」与「收到」状态徽章（不暴露匹配关系）。
  - 尚有人未完成寄出或收到时，点击「公开送礼人」在确认弹窗中**温和提示当前进度**，不强行阻断。

### 3.4 关键操作顺手度 ✅
- 结果页提供「一键复制完整收货信息（收件人 + 手机 + 地址）」。
- 创建成功页提供「一键复制完整邀请链接（`/join/inv_...`）」。
- `/reveal` 入口页补充返回首页按钮；票根成功页补充直接跳转「查看状态 / 修改资料」入口。

### 3.5 房主后台补齐「修改截止时间」UI ✅
- 在 `app/host/[id]/dashboard/page.tsx` 为 `OPEN`（且未擦除）状态的活动补齐修改 `deadline` 的交互（复用后端 `PATCH /api/activities/[id]`，提交时转 ISO UTC）。

---

## 四、工程与交互打磨（全部纳入）

### 4.1 自定义 Toast、确认弹窗与剪贴板降级 ✅
- 全站替换原生 `alert()` / `confirm()` 为轻量 Toast 提示与自定义确认弹窗（含擦除敏感信息的二次输入强确认弹窗）。
- 封装统一 `copyToClipboard` 工具（`navigator.clipboard.writeText` + `try/catch` + `textarea/execCommand` 降级），保障微信内置浏览器与移动端稳定可用。

### 4.2 代码清理与后台轮询优化 ✅
- 清理 `app/host/[id]/dashboard/page.tsx` 未使用的 state、图标导入和大段开发过程注释。
- 轮询监听 `document.visibilityState`，页面切至后台时暂停轮询，切回前台时立即刷新一次。

### 4.3 单元测试与工程脚本 ✅
- 在 `package.json` 补齐 `typecheck`、`test` 脚本。
- 为核心纯逻辑补齐自动化单元测试：AES-256-GCM 12 字节 IV 加解密与懒校验、Key 生成/前缀/校验工具、`matching` 纯随机循环链逻辑、擦除与状态流转规则。

### 4.4 依赖同大版本安全补丁检查 ✅
- 检查并升级 `next`、`react`、`react-dom`、`prisma` / `@prisma/client` 等至当前大版本最新安全补丁版本（更新 `package.json` 与 `package-lock.json`）。

---

## 五、目标数据模型参考（Schema 变更摘要）

```prisma
model Activity {
  id          String         @id // 24位 CSPRNG 字母数字（应用层生成）
  adminKey    String         @unique // 24位 CSPRNG 字母数字
  name        String
  description String?
  status      ActivityStatus @default(OPEN)
  deadline    DateTime
  scrubbedAt  DateTime?      // 敏感信息清除时间（非空即冻结写操作）
  createdAt   DateTime       @default(now())

  participants Participant[]
}

model Participant {
  id            String    @id // 24位 CSPRNG 字母数字（应用层生成）
  activityId    String
  nickname      String

  // 敏感信息（写入前 AES-256-GCM 12B-IV 加密；擦除后物理置 null）
  realName      String?
  socialAccount String?   // 擦除时一并物理置 null
  phone         String?
  address       String?

  noteToSanta   String    // 给送礼人的备注（愿望清单）
  noteToTarget  String?   // 给收礼人的祝福语（报名选填，MATCHED 阶段可改）

  // 档位 A：纯状态打卡
  sentAt        DateTime? // 我已寄出时间
  receivedAt    DateTime? // 我已收到时间

  createdAt     DateTime  @default(now())

  targetId      String?      @unique
  target        Participant? @relation("GiftCircle", fields: [targetId], references: [id])
  sender        Participant? @relation("GiftCircle")

  activity      Activity     @relation(fields: [activityId], references: [id], onDelete: Cascade)

  @@unique([activityId, nickname])
  @@index([activityId])
}
```
