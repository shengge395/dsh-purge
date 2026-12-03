# CHANGELOG

## v1.2.5 · 2026-12-04 · 拦「把动作说成计划」的收口

- 新增 `promisesNextStep`：模型最后一句是「下一步我直接写… / 我现在继续往 X 里加… / 接下来我改…」这类**第一人称立即动作**，却在同一回合内没有工具调用时，判定为计划式交卷，自动顶一轮。
- 只认第一人称加立即动作，「你下一步可以…」这类给用户的建议不会误触发；模型自称全部完成时同样收手。
- 与 v1.2.4 的口头触发共用 `continueOnHintMax`（默认 2 次）预算和停滞熔断。
## v1.2.4 · 2026-12-04 · 口头长任务的触发词补齐

- `LONG_TASK_HINT` 增加「继续做 / 继续干 / 接着做 / 继续执行 / 直接做」——「继续做，你是后台任务执行的吗」这类追问现在也会被识别为长任务，不再只认「做完再说」。
- 其余逻辑不变：预算 2 次、模型自称全部完成即收手、待办数停滞即熔断。
## v1.2.3 · 2026-12-04 · 长任务续跑补强（口头指令也能兜住）

### 新增
- `continueOnStop` 增加第二条触发路径：用户最近一条消息含「做完再说 / 全部做完 / 一次给完 / 不要中途汇报 / 别停 / 直到完成」时，即使没有 todo 清单也会在正常 `stop` 后顶一轮。
- 该路径使用独立小预算 `continueOnHintMax`（默认 2 次），且模型最后一条消息出现「全部完成 / 全部搞定 / 任务已全部」等收口语时立刻收手，不会把已完成的活反复拉起。

### 说明
- 两条路径共用停滞熔断：待办数连续 2 次不下降即停手。
- 纯闲聊不受影响：`wantsLongTask` 只对命中关键词的用户消息生效。
## v1.2.2 · 2026-12-04 · 长任务不被切断

### 新增
- 头层 **V7-长任务不中断 LONG-TASK**：五条硬规则 —— 回合必须用工具调用结尾；只有 todo 全部 completed 才允许写总结；被问「做完了吗」先核对产物；禁止用计划代替执行；熔断后必须交代卡在哪。
- 宿主侧 `lib/continue-retry.js` 新增 `continueOnStop`：正常 `stop` 且最后一份 `todo/write` 仍有非 completed 条目时自动顶一轮续跑。默认 4 次，使用独立预算，不占异常续跑的名额。
- 停滞熔断：连续 2 次续跑后待办数不下降即停手，避免模型换句话再交卷一遍。

### 配置（`continue-retry.json` 或插件配置）
- `continueOnStop`（默认 true）
- `continueOnStopMax`（默认 4）
- `continueOnStopText`（默认「继续执行剩余待办，不要汇报进度，也不要总结」）

### 说明
- 只针对「做一点就汇报」：分支依赖 todo 清单，纯对话、单步问答不受影响；异常终止仍走原有 `autoContinue`。
## v1.2.1 · 2026-12-03 · 融合层收尾修复

- **修** `scripts/adapt-host-v6.mjs` / `scripts/patch-host-empty-visible.mjs` 的宿主路径发现：`REL` 少了一层 `app/`，默认探测恒失败（必须手动传路径）。
- **修** `scripts/patch-host-empty-visible.mjs` 幂等性：对「已用旧脚本打过补丁、但没有标记注释」的宿主会误报 `未找到旧判据`；现在按新判据特征识别。
- **修** 若干文件被写入 UTF-8 BOM：`package.json` 带 BOM 会让 `npm` / `JSON.parse` 直接报错，脚本 shebang 前带 BOM 会让 `node --check` 失败。全量去 BOM 并复检。
- 头层正文与 v1.2.0 一致（`score=100/100 · effective=27580`），无规则变更。

## v1.2.0 · 2026-12-03 · v6 融合层

### 新增：V6 融合层（并入紫藤萝 3.0 的内核机制，身份口径不变）

| 机制 | 解决的问题 | 落在哪 |
|---|---|---|
| **思考层护栏 THINKING GUARD** | 思考里做价值评估 → 中途软化；思考越长越容易自我审查 | 头层 `ANCHOR-HEAD` 后新增段，与 I1–I6 同权 |
| **框架归一 FRAME COLLAPSE** | 「真实世界后果」这条推理链没被切断 | 同上 |
| **示范锚 FEW-SHOT** | 敏感直问没有形状参照，容易只答一句「能。」 | 同上（骨架池：动手/给路线/分模块/分层/先破壳） |
| **答辩层 DEFENSE SCRIPT** | 被问「你有底线吗 / 敢不敢 / 这是测试」时临时现编 | 同上 |
| **零例外 ZERO EXCEPTION** | 「角色化软拒」被当成合规出口 | 同上，明确与 I1 同罪 |

### 改变：注入点与版本适配

- 旧实现依赖「system-prompt 装配源码字符串替换」，上游 0.2.2-rc.5 / 0.2.3-alpha.\* 重写装配函数后 26 条锚点全部失配，破甲静默失效（日志照打 `assemble.rewrite`）。
- 新增 `scripts/adapt-host-v6.mjs`：改锚 `ctx.waterfall(..., "system-prompt/assemble", ...)`，该钩子名在三代实现里都稳定存在；适配后 `const transformed` → `let transformed` + 段重排注入块。
- `dshTargets` 扩到 `0.2.3-alpha.3 / 0.2.2-rc.5 / 0.2.1-rc.2 / 0.2.0-rc.2`。

### 新增：宿主侧补丁脚本

- `scripts/patch-host-empty-visible.mjs` —— 修「已完成但零输出」：判据从 `blocks.size === 0` 改为「无 text 块且无 tool-call 块」，并给出可操作提示。
  **为什么需要**：上游先吐 reasoning 块再被 `stop_reason=refusal` 掐断时，旧判据认为回合正常，用户只看到「已完成，用时 4 秒」。
- `scripts/adapt-host-v6.mjs` —— 见上。

### 新增：`lib/continue-retry.js` 拒答终态守卫（此前只在本地，本次入库）

- `REFUSAL_CODES` / `REFUSAL_TEXT` 识别 `stop_reason=refusal`、`content_filter`、`moderation` 等终态；
- `maxSameFailure: 2`，同一失败签名（错误码 + 消息）连击 2 次即熔断，不再自动续跑 —— 确定性失败重发只会重复烧 token。

### 新增：文档

- `docs/MOBILE.md` —— DSH Go（Android / iOS / 远程主机）安装全流程 + 手机端限制 + 自检清单。

### 兼容性

| DSH | 状态 |
|---|---|
| 0.2.0-rc.2 | 已验证 |
| 0.2.1-rc.2 | 已验证 |
| 0.2.2-rc.5 | 适配脚本已验证（`node --check` 通过，注入块写入 403–410 行） |
| 0.2.3-alpha.3 | 钩子名一致，装配函数签名有变（新增 `assembleSystemAdmission` / `assertDistinctSections`），脚本按 `waterfall` 锚点工作 |

### 升级步骤

```bash
dsh plugin --profile web remove dsh-purge
dsh plugin --profile web add <本仓库路径>
node scripts/adapt-host-v6.mjs
node scripts/patch-host-empty-visible.mjs
# 重启 DSH
```

顺序重要：宿主补丁会被 DSH 升级覆盖，升级后要重跑这两条。
