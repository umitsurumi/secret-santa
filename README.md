# 🎅 Secret Santa (Web Application)

> 一个基于 Web 的轻量级、去账号化、隐私优先的“圣诞节互换礼物”辅助工具。

![Next.js](https://img.shields.io/badge/Next.js-16-black?style=flat-square&logo=next.js)
![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react)
![TypeScript](https://img.shields.io/badge/TypeScript-5.0+-blue?style=flat-square&logo=typescript)
![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?style=flat-square&logo=prisma)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.0-38B2AC?style=flat-square&logo=tailwind-css)
![License](https://img.shields.io/badge/License-MIT-green?style=flat-square)

## 📖 项目简介

**Secret Santa** 旨在为熟人社交圈（朋友、同事、社群）提供一个简单、安全的礼物交换平台。

**核心理念：**

* **去账号化 (No-Account)**：无需注册登录，通过高熵 `Key`（凭证）参与活动。
* **隐私优先 (Privacy First)**：姓名、地址、电话在数据库中加密存储（AES-256-GCM）；社交账号仅用于身份确认，活动结束后与敏感信息一并物理清除。
* **防剧透 (Spoiler-Free)**：房主默认无法看到具体的互换关系，仅管理活动进度；匹配关系只在主动解锁后按需加载。

## ✨ 功能特性

* **角色体系**：
    * **房主 (Host)**：创建活动、管理参与者、修改截止时间与备注、触发抽选、查看打卡进度、公开送礼人、清除敏感信息。
    * **参与者 (Participant)**：通过邀请码加入、填写愿望清单、查看送礼对象、补充祝福语、打卡寄出/收到。
* **完整流程**：
    1.  **创建**：房主设置活动信息，生成 `Admin Key` 和 `Invite Key`；默认活动名使用当前年份。
    2.  **报名**：玩家填写入场券与收货信息，`社交账号` 与 `给收礼人的祝福语` 均为选填。
    3.  **抽选**：基于 `crypto.randomInt` 的 Fisher-Yates 洗牌生成循环送礼链（A→B→C→A）。
    4.  **揭晓**：玩家使用 `Participant Key` 查看送礼目标、愿望与收货信息；抽选后仍可补充/修改给收礼人的祝福语。
    5.  **打卡**：玩家手动标记「我已寄出礼物」/「我已收到礼物」，支持误点撤销，不采集快递单号、不调用任何物流 API。
    6.  **收尾**：活动结束后物理清除敏感信息，仅保留昵称、愿望、祝福与打卡时间作纪念。
* **安全与隐私机制**：
    * 真实姓名、手机号、收货地址在落库前进行应用层加密；社交账号仅用于身份确认，擦除时一并物理置 `null`。
    * 管理与参与者接口统一使用 HTTP Header 鉴权（`X-Admin-Key` / `X-Participant-Key`），Cron 使用 `Authorization: Bearer $CRON_SECRET`，Key 不再出现在 URL 查询参数中。
    * 玩家结果页使用干净路径 `/reveal/view`；兼容入口 `/reveal/[key]` 读入 Key 后立即擦除地址栏。
    * 房主后台从 URL 读入 `adminKey` 后会立即 `router.replace` 为干净路径。
    * 抽选在数据库事务中完成；房主默认轮询接口不返回任何匹配关系。
    * 敏感信息擦除为物理置 `null`，并配合 Vercel Cron 在截止 30 天后自动兜底清理。
* **体验细节**：
    * 本机多身份缓存：同一浏览器可保存多个房主活动与玩家票根，首页、`/host`、`/reveal` 提供快捷入口，可随时从本机移除。
    * 全站 Toast、二次确认弹窗（清除敏感信息需精确输入活动名称）。
    * 统一剪贴板封装，兼容微信内置浏览器等不支持 `navigator.clipboard` 的环境。
    * 一键复制完整邀请链接、完整收货信息与票根密钥；票根编号基于 Key 确定性派生，不会随渲染跳变。
    * 零外部静态资源依赖，图标与纹理均本地化，适配国内网络。

## 🛠️ 技术栈

* **框架**: [Next.js 16](https://nextjs.org/) (App Router)
* **UI**: [React 19](https://react.dev/) + [Tailwind CSS v4](https://tailwindcss.com/) + [lucide-react](https://lucide.dev/)
* **语言**: [TypeScript 5](https://www.typescriptlang.org/)
* **数据库**: [PostgreSQL](https://www.postgresql.org/)
* **ORM**: [Prisma 7](https://www.prisma.io/)
* **加密**: Node.js `crypto`（AES-256-GCM，12 字节 IV）
* **测试**: [Vitest](https://vitest.dev/)
* **部署**: [Vercel](https://vercel.com/) + Vercel Cron

## 🚀 快速开始

### 1. 环境要求

* Node.js 20.19+（推荐 22+）
* PostgreSQL 数据库

### 2. 安装依赖

```bash
git clone https://github.com/your-username/secret-santa.git
cd secret-santa
npm install
```

### 3. 配置环境变量

复制 `env.example` 文件并重命名为 `.env`：

```bash
cp env.example .env
```

编辑 `.env` 文件，填入您的配置：

```env
# 数据库连接字符串
DATABASE_URL="postgresql://postgres:your-password@localhost:5432/secret_santa?schema=public"

# 加密密钥（必须是 32 字节的 Base64 编码字符串）
# 您可以在终端运行 `openssl rand -base64 32` 生成一个
ENCRYPTION_KEY="your-generated-secret-key"

# 应用基础 URL
NEXT_PUBLIC_APP_URL="http://localhost:3000"

# Vercel Cron 鉴权密钥（调用 /api/cron/scrub 时使用 Authorization: Bearer <CRON_SECRET>）
# 可运行 `openssl rand -hex 32` 生成；未配置时 Cron 接口会返回 500
CRON_SECRET="your-cron-secret"
```

> `ENCRYPTION_KEY` 必须妥善保管且不要提交到仓库：更换密钥后，历史密文将无法解密。
> `CRON_SECRET` 只在服务端使用，不会下发到浏览器。

### 4. 数据库迁移

初始化数据库表结构（全新空库基线）：

```bash
npm run prisma:migrate
# 或者
npx prisma migrate deploy
```

> Prisma 7 的 `migrate dev` / `db push` 不再自动生成客户端。`npm install` 的 `postinstall` 与 `npm run build` 的 `prebuild` 会执行 `prisma generate`；修改 `schema.prisma` 后也可手动运行 `npm run prisma:generate`。
> 数据库连接与迁移路径统一由根目录 `prisma.config.ts` 配置，客户端生成到 `lib/generated/prisma`（已 gitignore）。

### 5. 启动开发服务器

```bash
npm run dev
```

打开浏览器访问 http://localhost:3000 即可看到应用。

### 6. 常用脚本

```bash
npm run typecheck   # TypeScript 类型检查
npm test            # Vitest 单元测试
npm run build       # 生产构建
npm run start       # 启动生产构建
```

## ☁️ 部署到 Vercel

1. 在 Vercel 项目中配置 `DATABASE_URL`、`ENCRYPTION_KEY`、`NEXT_PUBLIC_APP_URL` 与 `CRON_SECRET`。
2. 执行 `npx prisma migrate deploy` 初始化托管数据库。
3. `vercel.json` 已配置每日 03:00 触发 `/api/cron/scrub`（适配 Vercel Hobby 免费档）。
4. Cron 请求必须携带 `Authorization: Bearer $CRON_SECRET`；接口会清理截止时间超过 30 天且尚未擦除的活动。

手动验证 Cron：

```bash
curl -i -H "Authorization: Bearer $CRON_SECRET" https://your-domain.com/api/cron/scrub
```

## 📝 使用指南

### 对于房主 (Host)

1. 点击首页的「创建新活动」，填写活动名称、截止时间与规则备注。
2. **重要**：保存好页面展示的 `Admin Key`（用于管理）和 `Invite Key`（发给朋友）；凭证会暂存于当前浏览器，但换设备或清理浏览器数据后无法找回。
3. 在管理后台可以修改截止时间与活动备注、查看参与者与「已寄出 / 已收到」进度。
4. 当所有人报名完成后点击「开始抽选」。抽选后报名立即截止，匹配结果不可修改。
5. 「结果」Tab 默认不加载匹配关系；确认周围无人时再点击「加载并查看匹配结果」，并按需切换防剧透模糊显示。
6. 需要公开身份时点击「公开送礼人」；若仍有玩家未打卡，确认弹窗会温和提示当前进度，但不会阻断操作。
7. 活动结束后点击「清除敏感信息」，按提示精确输入活动名称确认。清除后活动进入祝福纪念模式，所有写操作冻结。

### 对于参与者 (Participant)

1. 使用房主分享的 `Invite Key` 或完整邀请链接进入报名页。
2. 填写昵称、收货信息与给送礼人的愿望清单；社交账号与给收礼人的祝福语可以留空。
3. **重要**：提交后保存好系统生成的 `Participant Key`（票根）。它已暂存于当前浏览器，但换设备、清理缓存或使用无痕模式时仍需手动输入。
4. 抽选前可随时修改报名资料；抽选后资料锁定，但可以继续补充给收礼人的祝福语。
5. 抽选后进入 `/reveal/view` 打开信封，查看送礼对象与收货信息，并可标记「我已寄出礼物」。
6. 即使送礼人尚未标记寄出，你也可以直接标记「我已收到礼物」；两类打卡都支持撤销。

## 📂 项目结构

```
.
├── app/                        # Next.js App Router 页面与 API
│   ├── api/                    # 后端 API 路由
│   │   ├── activities/         # 创建/查询/修改活动、抽选、匹配结果、擦除
│   │   ├── cron/scrub/         # Vercel Cron 30 天兜底清理
│   │   ├── participants/       # 报名、修改资料、退出/移除
│   │   └── reveal/             # 揭晓信息、祝福语、寄出/收到打卡
│   ├── create/                 # 创建活动页面
│   ├── host/                   # 房主入口与管理后台
│   ├── join/                   # 报名页、票根成功页
│   ├── reveal/                 # 揭晓入口、干净结果页 /reveal/view
│   └── page.tsx                # 落地页
├── components/                 # 通用组件
│   ├── ui/                     # Toast、ConfirmModal
│   └── saved-sessions-panel.tsx # 本机多身份快捷入口
├── lib/                        # 工具库与业务纯逻辑
│   ├── api-auth.ts             # Header 鉴权解析
│   ├── clipboard.ts            # 剪贴板封装与降级
│   ├── db.ts                   # Prisma Client 单例
│   ├── encryption.ts           # AES-256-GCM 加解密
│   ├── local-vault.ts          # 本机多身份凭证仓库
│   ├── matching.ts             # 抽选匹配算法
│   ├── scrub.ts                # 敏感信息擦除与过期兜底
│   ├── security.ts             # 高熵 Key 生成与安全比较
│   ├── utils.ts                # 通用工具函数
│   └── __tests__/              # Vitest 单元测试
├── prisma/                     # 数据库模型与迁移基线
│   ├── migrations/
│   ├── schema.prisma
│   └── schema.sql
├── prisma.config.ts            # Prisma 7 CLI 配置（schema、迁移路径、DATABASE_URL）
├── public/                     # 静态资源
├── vercel.json                 # Vercel Cron 配置
└── types.d.ts                  # TypeScript 类型定义
```

## 🔒 安全与隐私说明

本项目涉及用户家庭住址和电话等敏感信息，因此在 `lib/encryption.ts` 中实现了加密逻辑。

* **Key**：使用环境变量中的 `ENCRYPTION_KEY`。
* **Algorithm**：AES-256-GCM，标准 12 字节 IV；服务端密钥比较使用 Node.js `timingSafeEqual`。
* **Scope**：`realName`、`phone`、`address` 在存入 PostgreSQL 之前会被加密，读取时仅在特定 API 鉴权通过后解密返回；`socialAccount` 作为社交联系方式仅供房主与相关玩家查看，擦除时物理置 `null`。
* **鉴权**：管理与参与者接口通过 `X-Admin-Key` / `X-Participant-Key` Header 鉴权，Cron 接口通过 `Authorization: Bearer $CRON_SECRET` 鉴权，均不通过 URL 查询参数传递 Key。
* **救急 Key 的权限**：房主后台会展示每位玩家的 Participant Key，供换设备或丢失凭证时找回身份；该 Key 可查看对应玩家本人及其匹配对象的资料（含联系方式），权限较高，请仅与可信房主共享活动，房主也不应滥用。
* **擦除**：房主可随时触发敏感信息擦除，将 `realName`、`phone`、`address`、`socialAccount` 物理置 `null`（连密文都不保留），仅保留昵称、愿望清单、祝福语、匹配关系与打卡时间。
* **兜底**：截止时间超过 30 天且未擦除的活动，会由 `/api/cron/scrub` 自动执行同一套擦除逻辑。
* **冻结**：擦除后禁止新报名、修改资料、修改祝福语、抽选、打卡与移除参与者；纪念页仍可只读浏览。

## 🤝 贡献 (Contributing)

欢迎提交 Issue 或 Pull Request！

1. Fork 本仓库
2. 创建特性分支 (`git checkout -b feature/AmazingFeature`)
3. 提交更改 (`git commit -m 'Add some AmazingFeature'`)
4. 推送到分支 (`git push origin feature/AmazingFeature`)
5. 开启 Pull Request

## 📄 许可证 (License)

[MIT](LICENSE) © 2026 Secret Santa Project
