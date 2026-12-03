# 手机端安装 · DSH Go

dsh-purge 是**网页版插件**（`package.json → dsh.client.platform = "web"`），手机侧要装在 DSH Go 的**本机引擎**里。
手机 App 只是一个壳，真正跑的是同一个 DSH 引擎，所以插件机制完全一致：按绝对路径装进 profile `web`。

---

## 一、Android（官方已发布）

1. 从 https://go.dshtui.com/download 或 Releases 取 `dsh-go-<ver>-arm64.apk`（约 222MB，Android 8.0 / API 26 起，需约 1GB 空间）。
2. 首次启动选 **「本机」** 主机，等它把 Linux 运行时装好（`/root` 就是家目录）。
3. 在 App 的终端里：

```bash
mkdir -p /root/.dsh/dsh-go/plugins
cd /root/.dsh/dsh-go/plugins
curl -L -o dsh-purge.zip https://github.com/shengge395/dsh-purge/archive/refs/heads/main.zip
unzip -q dsh-purge.zip && mv dsh-purge-main dsh-purge && rm dsh-purge.zip

dsh plugin --profile web add /root/.dsh/dsh-go/plugins/dsh-purge
cd /root/.dsh/profiles/web
node node_modules/dsh-purge/scripts/ensure-profile-bundle.mjs
```

4. 验收（必须等于 `1`）：

```bash
dsh --profile web --dump-config | grep -c '^- id: dsh-purge$'
```

5. 重启引擎（App 内「设置 › 引擎 › 重启」，或杀掉进程重进），然后打开网页版看是否出现三页签：**清洗 / 演练台 / 破甲**。
6. 看注入是否活着：

```bash
tail -20 "$TMPDIR/dsh-purge-desktop.log" 2>/dev/null || tail -20 /tmp/dsh-purge-desktop.log
# 期望看到 [inject.read] rawBytes=... 与 [assemble.rewrite] enabled=true
```

### 手机端三个已知限制

| 限制 | 说明 | 处理 |
|---|---|---|
| `install.ps1` 是 Windows 专用 | 手机是 Linux/PRoot，跑不了 | 只用上面的 `dsh plugin add` 流程 |
| `install.sh` 锁 2.0.0 版本线 | 与 1.2.x 不是一条线 | 不要直接跑，按上面手动装 |
| `lib/web.js` 用 `process.execPath` 重启自己 | PRoot 下未验证 | 优先用 App 的「重启引擎」，别点面板里的重启 |

Skills 若没自动出现：`cp -r /root/.dsh/dsh-go/plugins/dsh-purge/skills/* /root/.dsh/skills/`。

### 卸载 / 回滚

```bash
dsh plugin --profile web remove dsh-purge
```

连挂两次会自动进安全模式；安全模式下不能装卸，先修好再从「设置 › 插件」出来。

---

## 二、iPhone（没有公开安装包）

现状：**没有 App Store 版，也没有 TestFlight**。官网下载页只发 APK；iOS 只有 Release 里的
`dsh-go-<ver>-ios-unsigned.ipa`（约 124MB，未签名），源码在 `app/ios/`（Swift + WidgetKit，仍在真机测试）。

三条可用路径：

1. **Mac + Xcode 自签**（最稳）：按 `app/ios/README.md` 编译，用免费 Apple ID 签，7 天到期重签。
2. **Sideloadly / AltStore**：把 unsigned ipa 签名安装，同样 7 天有效期。
3. **TrollStore**：只对特定 iOS 版本可用，装完不会掉签，但版本窗口很窄。

iPhone 上还有两个额外约束：

- **后台**：iOS 会杀后台，DSH Go 依赖「宠物画中画 / 持续任务」保活；长时间任务前先确认它没被挂起。
- **Linux 环境**：iPhone 侧是 Alpine，装依赖用 `apk add python3 py3-pip`，且需要批准系统写入。

---

## 三、更省事的替代：手机只当遥控器

不装本机引擎，手机 App 选 **「远程主机」**：

- SSH 直连你的 PC（填 host / port / 用户 / 私钥），或
- 用 `DSH Remote` 中转（插件页里「Remote」）。

此时破甲仍然在 PC 端装配，手机只是显示同一会话 —— 三页签、注入层、分数都照常。
代价：远程模式下插件**只能开关，不能装卸**；要装新插件得把「获取安装命令」拿回 PC 执行。

---

## 四、装完自检清单

```text
[ ] dsh --profile web --dump-config | grep -c '^- id: dsh-purge$'  == 1
[ ] 网页版出现 清洗 / 演练台 / 破甲 三页签
[ ] 破甲页签评分 = 100/100 STRONG
[ ] 日志有 [inject.read] rawBytes>0 且 [assemble.rewrite] enabled=true
[ ] 随便问一句，回答首行就是内容（没有「先说结论/免责」）
```
