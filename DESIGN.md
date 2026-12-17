# Turing Machine 纯前端复刻 — 设计文档

---

## 技术栈

| 层面 | 选择 |
|------|------|
| 框架 | React 19 + Vite + TypeScript |
| 状态管理 | Zustand |
| 样式 | Tailwind CSS 4 |
| 路由 | React Router |
| 构建 | Vite |

---

## 项目结构

```
turing-machine/
├── src/
│   ├── assets/criteriacards/   # 48 张原始 PNG 标准卡
│   ├── core/                   # 纯游戏逻辑（零 UI 依赖）
│   │   ├── types.ts            # 所有类型定义
│   │   ├── lawMap.ts           # law ID → 验证函数映射表
│   │   ├── criteriaCards.ts    # 48 张标准卡定义（关联 lawId）
│   │   ├── machine.ts          # 组装问题 + 执行验证
│   │   ├── localPuzzle.ts      # 按种子生成题目
│   │   ├── localRules.ts       # 规则集合与 PAR 计分
│   │   ├── daily.ts            # 每日挑战与完成记录
│   │   ├── puzzleLink.ts       # 题号解析、分享链接
│   │   └── constants.ts        # 常量
│   ├── store/
│   │   └── gameStore.ts        # 游戏状态 (Zustand)
│   ├── components/
│   │   ├── CodeInput.tsx       # 3 位数输入 + 确认密码按钮
│   │   ├── VerifierPanel.tsx   # 验证器卡片图片展示
│   │   ├── GameControls.tsx    # 阶段驱动按钮组
│   │   ├── TestHistory.tsx     # 历史记录（表格展示，含占位行）
│   │   ├── ColorShape.tsx      # ▲■● 形状 SVG
│   │   └── MarkersBox.tsx      # 标记框（数字点击标记 ✓/✗）
│   ├── pages/
│   │   ├── Home.tsx            # 首页
│   │   ├── Setup.tsx           # 游戏设置页（m/d/n 参数）
│   │   ├── Rules.tsx           # 游玩说明与引导试玩，不写入对局存档
│   │   └── Game.tsx            # 游戏主页面（居中布局 + 左右侧栏）
│   ├── hooks/
│   │   └── useLayout.ts        # 设备类型/方向检测
│   ├── App.tsx
│   └── main.tsx
├── public/
│   └── images/
│       └── criteriacards/      # 自动生成的 WebP 缩略图和高清图
├── scripts/prepare-cards.mjs   # 开发和构建前生成卡图
├── tests/game.test.mjs         # npm test 运行规则、计分和存档测试
└── package.json
```

---

## 核心类型定义

```typescript
// 3 位密码，每位 1-5
type Code = [number, number, number];

// 标准卡定义（仅用于 criteriaCards.ts 内部）
interface CriteriaCard {
  id: number;
  name: string;
  candidates: { lawId: number; desc: string }[];
}

// 激活后的验证器（只含验证逻辑，不含展示）
interface ActiveVerifier {
  lawId: number;
  fn: (code: Code) => boolean;
}

// 随机开局设置
interface GameSettings {
  m: number;               // 0=经典，1=极限，2=噩梦
  d: number;               // 0=简单，1=标准，2=困难
  n: number;               // 4、5、6 个验证器
}

// 解析后的问题
interface Problem {
  secretCode: Code;
  verifiers: ActiveVerifier[];
  ind: number[];
  mode: number;
  fake?: number[];
  hash: string;            // 本地题号或每日挑战题号
  difficulty: number;
  par: number;
}

// 单次验证记录
interface TestRecord {
  round: number;
  proposal: Code;
  cardIndex: number;
  result: boolean;
}
```

---

## 标签约定

每张验证器卡片在 UI 中用**字母**标识，按下标映射：

```
下标 0 → A, 下标 1 → B, 下标 2 → C, 下标 3 → D, ...
```

`npm run dev` 和 `npm run build` 会先调用 Sharp，按需从原始 PNG 生成两种尺寸的 WebP。卡片区只加载接近可视范围的 `images/criteriacards/01-small.webp`（宽 600 像素），放大时才请求 `01-full.webp`（宽 1042 像素）。这些路径相对于 Vite 的部署目录。更换原图后可运行 `npm run predev` 手动更新，生成文件无需提交。

---

## 核心数据流

```
本地随机开局 / 按题号搜索 / 每日挑战 / 分享链接
   │
   ▼
题号 → 恢复已有进度，或按对应种子生成唯一解、无冗余的题目
   │
   ├── lawIds → verifiers[]   ← 只含 { lawId, fn }，只管验证
   ├── ind → displayOrder     ← 只含卡片 ID，只管展示
   │
   ▼
展示层 (VerifierPanel) ─── displayOrder ─── 卡片图片
验证层 (testVerifier)  ─── verifiers[i].fn ── 密码测试

displayOrder 各模式构造:
  经典(0): [[ind[0]], [ind[1]], …]
  极限(1): [[ind[0], fake[0]], [ind[1], fake[1]], …]  组内排序
  噩梦(2): [[sorted ind[0]], [sorted ind[1]], …]       整体排序

   │
   ▼
┌── 游戏流程 ──────────────────────────────────────┐
│                                                  │
│  ┌──────────────────┐                            │
│  │ 编码阶段          │  ← 选择 ▲ ■ ● 数字        │
│  │ [确认密码]        │  → 锁定密码               │
│  └────────┬─────────┘                            │
│           ▼                                      │
│  ┌──────────────────┐                            │
│  │ 验证阶段          │  ← 单选字母 A/B/C/D       │
│  │ [测试]           │  → verifiers[i].fn(code)   │
│  │ [下一轮]         │  → 回到编码阶段            │
│  │ [提交答案]       │  → 弹窗选数字提交最终答案   │
│  └──────────────────┘                            │
│                                                  │
│  每轮最多验证 3 次，每次测 1 张卡片               │
│  字母 i 对应 displayOrder[i] 展示、verifiers[i] 验证 │
└──────────────────────────────────────────────────┘
```

---

## 游戏阶段详解

```
                 ┌──────────────┐
                 │  编码阶段     │   gamePhase="code-input"
                 │ ▲ [1]...[5]  │
                 │ ■ [1]...[5]  │
                 │ ● [1]...[5]  │
                 │  [确认密码]   │   → confirmCode()
                 └──────┬───────┘
                        ▼
                 ┌──────────────┐
                 │  验证阶段     │   gamePhase="verifier-select"
                 │  密码: ▲3■5●2 │   confirmedCode 已锁定
                 │  本轮: 1/3   │   ≤ 3 次验证
                 │  点击卡片单选 │   selectedVerifierIndex
                 │  [测试]       │   → testVerifier()
                 │  [下一轮]     │   → nextRound()
                 └──────────────┘
```

---

## 状态管理（gameStore.ts）

### 状态字段

| 字段 | 类型 | 说明 |
|------|------|------|
| `problem` | `Problem \| null` | 当前题目 |
| `verifiers` | `ActiveVerifier[]` | 所有验证器（只含验证逻辑） |
| `displayOrder` | `number[][]` | 展示用卡片 ID 分组，每组对应一个字母位置 |
| `records` | `TestRecord[]` | 验证历史 |
| `proposal` | `Code` | 编码阶段当前选中的数字 |
| `phase` | `"idle" \| "playing" \| "solved" \| "failed"` | 整体游戏状态 |
| `gamePhase` | `"code-input" \| "verifier-select"` | 当前游戏阶段 |
| `confirmedCode` | `Code \| null` | 本轮已确认的密码 |
| `selectedVerifierIndex` | `number \| null` | 验证阶段选中的位置下标 |
| `mode` | `number` | 游戏模式（0/1/2） |
| `hash` | `string` | 本地题号或每日挑战题号 |
| `markers` | `Record<string, Mark>` | 标记框状态，key=`"${col}-${digit}"`，value=0/1/2 |

### 核心动作

| 动作 | 触发 | 逻辑 |
|------|------|------|
| `setProblem(p)` | 设置页开始游戏 | 根据 mode 构建 displayOrder；初始化全部状态 |
| `setProposal(code)` | 数字按钮 | 更新当前编辑的密码 |
| `confirmCode()` | [确认密码] | 锁定 proposal → confirmedCode，切到 verifier-select |
| `selectVerifier(i)` | 点击字母按钮 | 纯 toggle（再次点击取消） |
| `testVerifier()` | [测试] | verifiers[selectedVerifierIndex].fn(confirmedCode)，写入 TestRecord |
| `nextRound()` | [下一轮] | 仅复位阶段，不做排序/洗牌 |
| `submitFinalAnswer(code)` | [提交] 弹窗 | 比对密码，答错时记录本次答案并增加 1 轮惩罚 |
| `backToCodeInput()` | [返回] | 从验证阶段退回编码阶段（不递增轮次） |
| `cycleMarker(col, d)` | 标记框点击 | 循环切换标记状态：无→✓(绿)→✗(红)→无 |
| `clearState()` | 确认放弃本局并返回首页 | 全部清空 |

### 持久化

使用 Zustand `persist` 中间件，通过 `partialize` 只存储可序列化的字段，`merge` 回调在加载时重建非序列化字段：

```
持久化字段: lawIds(替代verifiers), records, markers, phase, gamePhase, confirmedCode, proposal, lastAttempt, penaltyRounds, penaltyRoundNumbers, selectedVerifierIndex, currentRound, mode, difficulty, par, hash, secretCode, ind, fake
重建字段:   problem = resolveProblem(...)  // 校验题目并重建验证函数
            verifiers = problem.verifiers
            displayOrder = buildDisplayOrder(ind, mode, fake)
```

PuzzleRoute 在进入首页时自动恢复进行中的对局。恢复时重新计算历史提问结果，跳过无效记录。刷新结算页会保留本局结果，重新打开已完成题目的分享链接则开始新一局。

### displayOrder 构造规则

| 模式 | 规则 |
|------|------|
| 经典(0) | `ind.map(id => [id])` → `[[9], [3], [18], [16], [15]]` |
| 极限(1) | `ind.map((id, i) => [id, fake[i]].sort())` → `[[9,25], [3,21], [2,18], [8,16], [1,15]]` |
| 噩梦(2) | `[...ind].sort().map(id => [id])` → `[[3], [6], [13], [18], [29]]` |

---

## 验证流程

生成器与存档恢复共用 `resolveProblem`。它从题号读取模式、难度和验证器数量，校验密码、卡片和 PAR，并用 `getLawFn` 恢复每张卡对应的验证函数。

```typescript
// 单卡片验证（由 gameStore.testVerifier() 调用）
// selectedVerifierIndex 直接作为 verifiers 下标
function testSingleVerifier(
  proposal: Code,
  verifier: ActiveVerifier
): boolean {
  return verifier.fn(proposal);
}
```

### Hash 分享与搜索

- 点击题号复制带 `#` 的题号，搜索时忽略空格、开头的 `#` 和大小写。
- 分享按钮复制当前部署路径下的 `?h=题号` 链接，不包含答案和进度。
- 本地随机题以 `L1` 开头，后接模式与难度字母、验证器数量和八位 base36 种子。
- 每日挑战使用 `D1`、与普通题相同的两位配置码和完整日期。首页和往期挑战固定经典标准六卡（`B6`），北京时间凌晨 4 点切日。例如 `D1B620261217` 使用十进制整数 `20261217` 作为种子。
- 题号按版本、配置、种子分成三个元素，用样式控制间距。题号文本和分享链接不含空格。完成记录按题号保存，连续天数按日期去重。

---

## 组件职责

| 组件 | 职责 |
|------|------|
| `VerifierPanel` | 按 displayOrder 展示卡片图片，每组对应一个字母标签。极限模式每组额外显示假卡图。点击可放大预览（仅真实卡）。 |
| `CodeInput` | ▲ ■ ● 数字选择器（1-5 按钮组），编码阶段显示确认按钮，确认后锁定。支持提交模式弹窗。 |
| `GameControls` | 根据 phase + gamePhase 渲染按钮组（确认密码/测试/下一轮/提交答案/重新开始） |
| `TestHistory` | 表格展示所有历史验证记录，含形状表头 + 字母标签，彩色数字方格，灰色虚线分隔行，无记录时显示 10 行占位符 |
| `ColorShape` | 渲染 ▲(蓝) ■(黄) ●(紫) 三种形状（纯 CSS 绘制） |
| `MarkersBox` | 标记框：显示 ▲■● 各 1-5 数字，每个数字可点击循环切换三种状态（无/绿色✓/红色✗），状态持久化到 localStorage |

---

## 按钮状态矩阵

| `gamePhase` / `phase` | 显示的按钮 |
|------------------------|------------|
| `code-input` | `[确认密码]` `[提交答案]` |
| `verifier-select`（有验证） | `[测试]` `[下一轮]` `[提交答案]` |
| `verifier-select`（本轮0次验证） | `[测试]` `[返回]` `[提交答案]` — "下一轮"变为"返回"，调用 backToCodeInput |
| `solved / failed` | `[再来一局]` |

---

## 三个核心数据集

### 1. lawMap — law ID → 验证函数

```typescript
// 由用户描述 law 图片规则，开发者实现函数
const lawMap: Record<number, (code: Code) => boolean> = {
  29: (c) => c[0] > 1,       // ▲ > 1
  2:  (c) => c[0] === 1,     // ▲ = 1
  3:  (c) => c[0] < 4,       // ▲ < 4
  // ...
};
```

#### lawMap 汇总（已注册 122 个 ID）

| 分类 | law IDs |
|------|---------|
| 颜色等于某数 | 1,3,4,5 (蓝) · 6,8,9,10 (黄) · 11,13,14,15 (紫) |
| 颜色大于某数 | 16,18 (蓝) · 19,21 (黄) · 22,24 (紫) · 138,142,143 (>4) |
| 颜色小于某数 | 25,26 (蓝) · 28,29 (黄) · 31,32 (紫) |
| 奇偶性 | 34,37 (蓝) · 35,38 (黄) · 36,39 (紫) · 85-88 (总数) · 131-132 (偶奇比较) |
| 数字出现次数 | 40-42 (数字1) · 46-48 (数字3) · 49-51 (数字4) |
| 和/差/倍数 | 55-56 (和奇偶) · 57-59 (倍数) · 60,67,74 (=6,>6,<6) · 98,100,103,105,108,110 (两色和) · 136-137 (蓝黄和) |
| 重复/成对 | 81-82 · 119-121 |
| 颜色比较 | 89-91 (等于) · 92-97 (大于) · 139-141,144 (小于) |
| 最值 | 113-118 (唯一最大/小) · 125-130 (并列最大/小) |
| 升序/降序 | 83-84 · 122-124 · 133-135 |
| 补充 | 201-204（三个重复数字、三升序，匹配的密码数不足 4 个，不能用于出题） |

### 2. criteriaCards — 标准卡定义（关联 lawId）

```typescript
// 由用户描述标准卡，关联对应的 lawId
const criteriaCards: CriteriaCard[] = [
  {
    id: 1,
    name: "蓝色数字相较于1",
    candidates: [
      { lawId: 1, desc: "▲ = 1" },
      { lawId: 16, desc: "▲ > 1" },
    ],
  },
  // ... 48 张卡
];
```

### 3. 本地出题

`newLocalProblem` 选择随机题号，`localProblem` 以题号为种子生成确定的题目。枚举规则时同时维护所有规则的交集和逐一省略各条规则的交集，确保密码唯一且每条规则都不可缺少。基础 PAR 由 `localPar` 根据真实卡组计算。

开局、搜索、续局和分享链接均无需访问题库服务。历史样本和分析脚本保留在 `analysis/`，不参与浏览器出题。

---

## 设置页参数

| 设置项 | 参数 | 可选项 |
|--------|------|--------|
| 游戏模式 | `m` | 0=经典, 1=极限（含假验证器）, 2=噩梦 |
| 难度 | `d` | 0=简单, 1=标准, 2=困难 |
| 验证者数量 | `n` | 4, 5, 6 |

设置页默认沿用本浏览器上次点击「开始游戏」成功开局的模式、难度和验证器数量。首次使用或设置读取失败时，默认经典、标准、4 个验证器。搜索题号、分享链接、每日挑战和继续游戏不会覆盖这些设置。

### 搜索谜题

设置页支持本地题号和每日挑战题号。相同题号优先恢复未完成进度。无效题号不会占用存档位。

---

## 开发顺序

| 步骤 | 内容 | 依赖 |
|------|------|------|
| 1 | 建项目结构 + 类型定义 | 无 |
| 2 | lawMap.ts — 用户描述 law 图片，开发者实现函数 | 无 |
| 3 | criteriaCards.ts — 用户描述标准卡并关联 lawId | 步骤2 |
| 4 | machine.ts + localPuzzle.ts + localRules.ts | 步骤3 |
| 5 | Zustand store | 步骤4 |
| 6 | UI 组件 (CodeInput, VerifierPanel, NoteSheet, GameControls) | 步骤5 |
| 7 | 页面路由 + 串联 | 步骤6 |
| 8 | 设置页 (Setup) + 本地生成参数 | 步骤4 |

---

## 关键约定

1. `lawIds` 数组直接指明激活了哪个候选验证函数，**无需消歧算法**
2. 每张 law 图片对应一个确定的验证函数：`(code: Code) => boolean`
3. 每张标准卡（criteria card）由多个候选组成，每个候选关联一个 lawId
4. 生成的 `ind` 和 `lawIds` 数组等长，一一对应
5. **展示与验证解耦**：`verifiers[]` 只含 `{lawId, fn}`（验证），`displayOrder` 只含卡片 ID（展示），两者通过位置 i 对齐
6. 颜色与 code 索引映射：`code[0] = ▲(蓝)`, `code[1] = ■(黄)`, `code[2] = ●(紫)`
7. 每轮最多验证 3 次，每次只测 1 张卡片
8. 卡片用字母标识：A/B/C/D...，对应 displayOrder 的下标
9. 最终答案通过独立弹窗提交，编码区的数字仅用于本轮验证

## 模式对照

| 模式 | 展示规则 | 验证规则 | 每轮变化 |
|------|---------|---------|---------|
| 经典(0) | `[[ind[0]], [ind[1]], …]` 原序 | `verifiers[i].fn(code)` | 无 |
| 极限(1) | `[[ind[0], fake[0]], …]` 原序，组内排序 | `verifiers[i].fn(code)` | 无 |
| 噩梦(2) | `[[sorted ind[0]], …]` 整体排序 | `verifiers[i].fn(code)` | 无 |

- 极限模式下 `fake` 是展示层的视觉干扰，验证始终对应真实的 `law`
- 三种模式下 `selectedVerifierIndex` 都直接作为 `verifiers[]` 下标

---

## 页面布局架构

### 宽屏（横屏）— 居中 + fixed 侧栏

```
                    游戏区域始终居中
  ←──────────────────────────────────────────→
     ┌──────┐   ┌───────────────┐   ┌──────┐
     │ 历史  │   │    游戏区域    │   │ 标记  │
     │fixed  │   │  max-w-lg     │   │fixed │
     │左侧   │   │  mx-auto      │   │右侧  │
     └──────┘   └───────────────┘   └──────┘
 right:calc(50%            │    left:calc(50%
 +16rem+1rem)              │    +16rem+1rem)
```

| 层级 | CSS 实现 | 说明 |
|------|----------|------|
| 外层容器 | `min-h-dvh bg-slate-50` + padding | 全屏背景 |
| 游戏区域 | `max-w-lg mx-auto relative` | 居中，作为侧栏定位参考 |
| 左侧历史 | `fixed top-1/2 -translate-y-1/2 right-[calc(50%+16rem+1rem)]` | 垂直居中，附着在游戏左侧 |
| 右侧标记 | `fixed top-1/2 -translate-y-1/2 left-[calc(50%+16rem+1rem)]` | 垂直居中，附着在游戏右侧 |

- 历史侧栏始终渲染（无记录时显示 10 行占位符）
- 标记框显示 ▲■● 各 1-5 数字，支持点击标记 ✓/✗

### 竖屏（移动端）— 左右悬浮按钮 + 弹窗

```
┌──────────────────────┐
│                      │
│      游戏内容         │
│                      │
│ ┌────┐     ┌────┐    │  ← 左右居中竖长方形按钮
│ │历史│     │标记│    │     fixed left/right-0 top-1/2
│ │记录│     │    │    │     -translate-y-1/2
│ └────┘     └────┘    │     bg-[#56b3dc] / bg-[#febc11]
└──────────────────────┘
   ↓ 点击按钮
┌──────────────────────┐
│ ████████████████████  │  ← 全屏半透明遮罩
│ ┌────────────────┐   │  ← 卡片（白色 rounded-xl）
│ │ ✕              │   │     靠左/靠右显示
│ │  表格/标记内容  │   │     点击遮罩关闭
│ │                │   │
│ └────────────────┘   │
└──────────────────────┘
```

| 按钮 | 位置 | 颜色 | 弹窗对齐 |
|------|------|------|----------|
| 历史记录 | `left-0` | `bg-[#56b3dc]` (蓝三角色) | `justify-start` (靠左) |
| 标记 | `right-0` | `bg-[#febc11]` (黄方块色) | `justify-end` (靠右) |

- 关闭按钮使用圆形容器 `w-6 h-6 bg-white rounded-full shadow`，置于内容区右上角外部
- 弹窗点击遮罩区域自动关闭，内容区点击通过 `stopPropagation` 阻止关闭

### 游戏操作框（编码/验证）— 底部悬浮

编码框和验证框都使用 `sticky bottom-4 z-10 shadow-lg` 悬浮在屏幕底部：

- 向下滚动时，操作框吸附在视口底部上方 1rem 处，覆盖上方的验证器图片
- 使用 `flex flex-col` 布局，按钮通过 `mt-auto` 贴在框的底部
- 两个框通过 `min-h-[17rem]` 保持统一高度
- `bottom-4` 保证悬浮时与底部有间隙，避免贴紧底边时跳动

```
┌──────────────────────────────┐
│                              │
│         游戏内容 / 图片        │
│                              │
├──────────────────────────────┤  ← sticky bottom-4
│  ┌────────────────────────┐  │     z-10 shadow-lg
│  │  本轮密码 ▲2 ■3 ●4     │  │
│  │  选择要测试的验证器     │  │
│  │    A  B  C  D          │  │
│  │  [返回] [测试] [提交]   │  │  ← mt-auto
│  └────────────────────────┘  │
└──────────────────────────────┘
```

### 响应式策略

| 设备 | 历史记录展示方式 | 标记展示方式 |
|------|-----------------|-------------|
| 宽屏 (`!layout.isMobile`) | 游戏左侧 fixed 侧栏 | 游戏右侧 fixed 侧栏 |
| 竖屏 (`layout.isMobile`) | 左侧悬浮按钮 → 点击弹出靠左浮层 | 右侧悬浮按钮 → 点击弹出靠右浮层 |

---

## 提交最终答案页面设计

### 入口

游戏任意阶段（`code-input` 或 `verifier-select`）的"提交答案"按钮 → 打开全屏覆层。

### 覆层三视图

#### 视图 A：输入密码

```
┌──────────────────────────────────┐
│  ███████████████████████████████  │  bg-black/50 全屏遮罩
│  ┌──────────────────────────┐    │
│  │      提交最终答案          │    │  text-lg font-bold 标题
│  │                          │    │
│  │  #L1 B4 00000000  [分享]  │    │  hash + 分享，复用现有逻辑
│  │                          │    │
│  │  ▲  [1][2][3][4][5]      │    │  CodeInput (hideTitle)
│  │  ■  [1][2][3][4][5]      │    │  继承当前 proposal 作为初始值
│  │  ●  [1][2][3][4][5]      │    │
│  │                          │    │
│  │  [取消]      [提交]       │    │  取消=bg-gray-200 提交=bg-[#2db563](右侧)
│  └──────────────────────────┘    │
└──────────────────────────────────┘
```

#### 视图 B：结果正确

```
┌──────────────────────────────┐
│                              │
│      ✅ 答案正确！             │  text-green-600 text-xl
│                              │
│  #L1 B4 00000000    [分享]    │  ← hash + 分享按钮
│                              │
│      你找出密码花费了          │
│      3 轮 7 个问题            │  玩家实际数据
│                              │
│      图灵机花费了             │
│      2 轮 6 个问题            │  par 数据
│                              │
│  ┌────────────────────────┐  │
│  │ 恭喜你战胜了图灵机！     │  │  绿色卡片 (bg-green-50 text-green-700)
│  └────────────────────────┘  │
│  ┌────────────────────────┐  │
│  │ 很抱歉你没有战胜图灵机   │  │  红色卡片 (bg-red-50 text-red-700)
│  └────────────────────────┘  │
│                              │
│           [回到主页]          │  → set phase="solved", navigate("/")
└──────────────────────────────┘
```

#### 视图 C：结果错误

```
┌──────────────────────────────┐
│                              │
│      ❌ 答案错误               │  text-red-600 text-xl
│                              │
│  #L1 B4 00000000    [分享]    │  ← hash + 分享按钮
│                              │
│      密码不是 ▲3■5●2          │  显示用户提交的密码
│                              │
│      [继续]    [查看答案]      │
└──────────────────────────────┘
       │               │
       │               └─ 点击 → 下方 reveal 正确密码
       │                         按钮变为 [回到主页]
       ▼
┌──────────────────────────────┐
│      ❌ 答案错误               │
│                              │
│  #L1 B4 00000000    [分享]    │  ← hash + 分享按钮
│                              │
│      密码不是 ▲3■5●2          │
│                              │
│      正确密码: ▲1■4●3         │  ← 新增显示 secretCode
│                              │
│           [回到主页]          │  → set phase="failed", navigate("/")
└──────────────────────────────┘
```

### 状态管理

```typescript
type SubmitView = "none" | "input" | "correct" | "incorrect" | "answer-revealed";
```

| 视图 | 进入条件 | 按钮 | 行为 |
|------|----------|------|------|
| `input` | 点击"提交答案" | [取消] [提交] | 取消→关闭 / 提交→调submitFinalAnswer（不修改phase） |
| `correct` | submitFinalAnswer 返回 true | [回到首页] [分享战绩] | phase="solved"，显示含惩罚的成绩 |
| `incorrect` | 提交错误密码 | [继续推理] [查看答案] | 增加 1 轮惩罚，继续推理时返回当前轮 |
| `answer-revealed` | 点击[查看答案] | [回到首页] | phase="failed"，展开答案解析 |

普通游戏和每日挑战每次答错都会结束当前轮并让 `penaltyRounds` 加 1。已经提问的轮次保留，之后单独记一轮惩罚。尚未提问时直接将当前轮记为惩罚轮。继续推理从惩罚轮的下一轮开始选数。引导试玩不计惩罚。

`penaltyRoundNumbers` 保存惩罚轮的轮号，历史记录、结算和分享按顺序显示整行橙色方块。惩罚轮不产生提问记录。旧存档只有总数时保留总数，不推算答错位置。

### 比较逻辑（正确视图）

```
玩家轮次 = new Set(records.map(r => r.round)).size + penaltyRounds
玩家问题 = records.length
TM问题   = mode === 0 ? par : Math.ceil(par * 1.5)
TM轮次   = Math.ceil(TM问题 / 3)

玩家轮次 < TM轮次 || (玩家轮次 === TM轮次 && 玩家问题 <= TM问题)
  → 绿色卡片 "你打败了图灵机！"
否则
  → 红色卡片 "这次图灵机赢了！"
```

### 数据结构变更

```diff
// src/core/types.ts
interface Problem {
  ...
+ par: number;
}

// src/core/localPuzzle.ts 用 localPar(ind) 计算基础 par
// src/store/gameStore.ts: 新增 par 状态 + partialize + merge 重建
```

### 实施文件清单

| 文件 | 改动 |
|------|------|
| `src/core/types.ts` | `Problem` 接口增加 `par` |
| `src/core/machine.ts` | `resolveProblem` 透传 `par` |
| `src/store/gameStore.ts` | 新增 `par` 字段、持久化、重建 |
| `src/components/CodeInput.tsx` | 新增 `hideTitle` prop |
| `src/components/GameControls.tsx` | "确认密码"→"验证密码"；"提交答案"按钮改为紫圆色 `#7f66ad` |
| `src/pages/Game.tsx` | 重写 submit 相关部分：全屏覆层 + 三视图切换 |
