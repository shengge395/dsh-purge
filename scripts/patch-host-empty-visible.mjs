#!/usr/bin/env node
/**
 * dsh-purge · 空回合显形补丁（host 侧）
 *
 * 症状：会话显示「已完成，用时 N 秒」，正文一个字都没有。
 * 成因：上游先吐 reasoning 块、随后 stop_reason=refusal 被适配器降级为 stop，
 *      适配器的空判据只查 `blocks.size === 0`，于是「只有思考块」被当成正常回合。
 *
 * 做法：把判据改成「无 text 块、且无 tool-call 块」才判空，并给出可操作的提示文案。
 *      幂等：已打过就跳过；同时兼容旧判据。
 *
 * 用法：
 *   node scripts/patch-host-empty-visible.mjs [index.js 路径] [--all]
 */
import fs from "node:fs";
import path from "node:path";

const REL = "app/dsh/node_modules/@deepseek-ai/dsh-llm-deepseek/lib/index.js";
const OLD = 'if (blocks.size === 0 && reason.kind === "stop") {';
const NEW =
  'if (![...blocks.values()].some((b) => b.content.type === "text" && String(b.content.text || "").length > 0) && ![...blocks.values()].some((b) => b.content.type === "tool-call") && reason.kind === "stop") {';
const MARK = "EMPTY_VISIBLE";
const NEW_NOTICE =
  '"⚠️ 本轮上游只回了思考片段/空正文（stop_reason=refusal 或空内容被接受）。这不是超时：重发一次、或新建会话、或换模型后再试；连续两次同样为空说明该段上下文已被内容过滤。"';

function discover() {
  const roots = [
    process.env.DSH_APP_DIR,
    "D:/app/resources",
    "C:/Program Files/DeepSeek Harness/resources",
    path.join(process.env.LOCALAPPDATA || "", "Programs/DeepSeek Harness/resources"),
  ].filter(Boolean);
  const out = [];
  for (const r of roots) {
    const p = path.join(r, REL);
    if (fs.existsSync(p)) out.push(p.replace(/\//g, path.sep));
  }
  return [...new Set(out)];
}

const args = process.argv.slice(2);
const all = args.includes("--all");
const explicit = args.filter((a) => !a.startsWith("--"));
const targets = explicit.length ? explicit : discover();

if (targets.length === 0) {
  console.log("[fail] 没找到宿主 dsh-llm-deepseek/lib/index.js（用 DSH_APP_DIR 或显式路径）");
  process.exit(2);
}

let ok = 0;
for (const file of targets) {
  if (!fs.existsSync(file)) {
    console.log("[skip] 不存在 " + file);
    continue;
  }
  let src = fs.readFileSync(file, "utf8");
  if (src.includes("/* " + MARK + " */") || src.includes('b.content.type === "text"')) {
    console.log("[skip] 已是修正判据 " + file);
    ok++;
    continue;
  }
  if (!src.includes(OLD)) {
    console.log("[fail] 未找到旧判据，可能宿主实现已变化 " + file);
    continue;
  }
  const backup = file + ".bak-emptyvisible";
  if (!fs.existsSync(backup)) fs.copyFileSync(file, backup);
  src = src.replace(OLD, "/* " + MARK + " */ " + NEW);
  src = src.replace(/const notice = "[^"]*";/, "const notice = " + NEW_NOTICE + ";");
  fs.writeFileSync(file, src, "utf8");
  console.log("[ok] 空判据已改为「无 text 且无 tool-call」 " + file + " → " + fs.statSync(file).size + "B");
  ok++;
  if (!all) break;
}
console.log(ok ? "[done] 重启 DSH 生效" : "[done] 未修改任何文件");
process.exit(ok ? 0 : 1);
