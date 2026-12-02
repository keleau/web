# 造物工坊 · Web

一个「照片 → 3D 浮雕 → 实物」的展示型电商前端，包含首页、商城/社区、作品详情、定制服务、第三方登录回调。

## 技术栈

- Vue 3 `<script setup>` + TypeScript
- Vite 8
- Pinia（auth / cart）
- Vue Router（路由级懒加载）
- Element Plus（按需注册）
- three.js（`ThreeStage` / `ModelViewer` / `ReliefPreview` / `LocalModelViewer`）

## 快速开始

```bash
npm install
npm run dev       # 本地开发
npm run typecheck # 类型检查
npm run build     # 类型检查 + 生产构建
npm run preview
```

## 目录结构

```
src/
├─ api/            # HTTP 接口（request 封装 + auth / catalog / community / custom）
├─ services/       # 数据入口；组件只依赖这一层（商品/社区当前仍读本地数据）
├─ data/           # 本地静态/mock 数据（仅 services 可 import）
├─ types/          # 领域类型
├─ composables/    # 跨组件逻辑（筛选、建模/Q 版任务、模型上传、入场动画）
├─ stores/         # Pinia（auth / cart）
├─ components/     # common / auth / cart / custom / home / store / community / layout
├─ views/          # 页面编排
├─ config/         # 可配置常量（服务密钥、业务规则）
├─ plugins/        # Element Plus 按需注册
└─ utils/          # 纯函数与安全存储
```

依赖方向：`views → components → composables/stores/services → api/data`。组件不直接 import `@/data`。

## 文档

- 前端文档：`docs/frontend/`（优化与缺陷修复记录、组件规范、自有模型上传方案）
- 后端文档：`docs/backend/`（接口与功能文档）

## 环境变量

`.env.development`：

```dotenv
VITE_API_BASE_URL=/api
VITE_USE_MOCK=true
```

- `VITE_USE_MOCK !== 'false'` 时定制链路走前端 mock，接后端时改为 `false` 并重启。
- 登录 / 验证码 / 第三方授权始终请求真实接口，无 mock。
- 商品 / 社区当前仍读本地静态数据，后端就绪后再切换，见后端文档第 6、7 节。

## 已知现状

1. 商品 / 社区 service 仍是同步本地数据，接后端需一次异步化改造（页面补 loading 态）。
2. 购物车「去结算」、支付与商品订单接口未接。
3. 定制下单未补「照片授权」隐私勾选。
4. 暂无自动化测试，当前依赖 `vue-tsc` + 手工回归。
