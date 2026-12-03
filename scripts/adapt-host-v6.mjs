#!/usr/bin/env node
/**
 * dsh-purge · v6 版本无关注入点适配器
 *
 * 背景：dsh-purge 旧的注入实现依赖「system-prompt 装配源码字符串替换」，
 *      上游 0.2.2-rc.5 / 0.2.3-alpha.* 重写了装配函数后，26 条锚点全部失配，
 *      破甲静默失效（日志仍打印 assemble.rewrite，但 sections 未被重排）。
 *
 * 做法：不再改装配源码，改锚 `ctx.waterfall(..., "system-prompt/assemble", ...)` 那一行
 *      —— 该钩子名在三代 system-prompt 里各出现 1 次，且语义稳定（装配后回调）。
 *      在回调返回后把 dsh-purge 段提到最前，其余段顺序不变。
 *
 * 用法：
 *   node scripts/adapt-host-v6.mjs                 # 自动发现宿主安装
 *   node scripts/adapt-host-v6.mjs <index.js 路径>  # 指定文件
 *   node scripts/adapt-host-v6.mjs --all            # 适配全部发现的副本
 */
import fs from "node:fs";
import path from "node:path";

const ANCHOR = '"system-prompt/assemble"';
const MARK = "dshPurgeSections";
const REL = "app/dsh/node_modules/@deepseek-ai/dsh-system-prompt/lib/index.js";

const INJECT = `
		// [dsh-purge] v6 · 版本无关注入点：锚在 system-prompt/assemble waterfall 之后
		{
			const purgeSections = (transformed.sections || []).filter((s) => String((s && s.name) || "").startsWith("dsh-purge") && String(s.text || "").length > 0);
			const purgeRest = (transformed.sections || []).filter((s) => !String((s && s.name) || "").startsWith("dsh-purge"));
			if (purgeSections.length > 0) transformed = { ...transformed, sections: [...purgeSections, ...purgeRest] };
		}`;

function discover() {
  const roots = [
    process.env.DSH_APP_DIR,
    process.env.DEEPSESEEK_HARNESS_DIR,
    "D:/app/resources",
    "C:/Program Files/DeepSeek Harness/resources",
    path.join(process.env.LOCALAPPDATA || "", "Programs/DeepSeek Harness/resources"),
  ].filter(Boolean);
  const found = [];
  for (const r of roots) {
    const p = path.join(r, REL);
    if (fs.existsSync(p)) found.push(p.replace(/\//g, path.sep));
  }
  return [...new Set(found)];
}

const args = process.argv.slice(2);
const all = args.includes("--all");
const explicit = args.filter((a) => !a.startsWith("--"));
const targets = explicit.length ? explicit : discover();

if (targets.length === 0) {
  console.log("[fail] 没找到宿主 dsh-system-prompt/lib/index.js");
  console.log("       用 DSH_APP_DIR=<...>/resources 指定，或直接传文件路径");
  process.exit(2);
}

let ok = 0;
for (const file of targets) {
  if (!fs.existsSync(file)) {
    console.log("[skip] 不存在 " + file);
    continue;
  }
  let src = fs.readFileSync(file, "utf8");
  if (src.includes(MARK)) {
    console.log("[skip] 已注入 " + file);
    ok++;
    continue;
  }
  const lines = src.split("\n");
  const idx = lines.findIndex((l) => l.includes(ANCHOR) && l.includes("waterfall"));
  if (idx < 0) {
    console.log("[fail] 找不到 waterfall 锚点（这份宿主的装配实现可能又变了） " + file);
    continue;
  }
  const line = lines[idx];
  const indent = (line.match(/^\s*/) || [""])[0];
  lines[idx] = line.replace("const transformed = await", "let transformed = await");
  if (lines[idx] === line) {
    console.log("[fail] 该行不是 `const transformed = await ...` 形状，拒绝盲改 " + file);
    continue;
  }
  lines.splice(idx + 1, 0, INJECT.trimEnd());
  const backup = file + ".bak-v6adapt";
  if (!fs.existsSync(backup)) fs.copyFileSync(file, backup);
  fs.writeFileSync(file, lines.join("\n"), "utf8");
  console.log("[ok] 注入点已写入 " + file + " → " + fs.statSync(file).size + "B（备份 .bak-v6adapt）");
  ok++;
  if (!all) break;
}

console.log(ok ? `[done] ${ok} 个文件就绪，重启 DSH 生效` : "[done] 0 个文件被修改");
process.exit(ok ? 0 : 1);
