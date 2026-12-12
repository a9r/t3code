#!/usr/bin/env node
// 3k fork 品牌巡检：上游同步并跑完 apply-brand 后，找出新增或遗漏的品牌位置。
// 只扫描参与构建的源码目录；测试文件单独标记为 warning，因为其中可能有合法的旧品牌夹具。

import { CHECK_ROOTS, PATTERNS, TEST_FILE, isAllowed, walk } from "./brand-rules.mjs";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import { ROOT } from "./brand-rules.mjs";

const findings = [];
for (const root of CHECK_ROOTS) {
  for await (const file of walk(root)) {
    let text;
    try {
      text = await NodeFSP.readFile(NodePath.join(ROOT, file), "utf8");
    } catch {
      continue;
    }
    if (!/\bT3 Code\b|com\.t3tools\.t3code|\bt3\.codes\b/u.test(text)) continue;
    const lines = text.split("\n");
    for (const [index, line] of lines.entries()) {
      for (const { id, pattern, level } of PATTERNS) {
        // 测试里的上游域名是协议夹具，不算遗漏；只保留旧品牌的 warning。
        if (id === "upstream-domain" && TEST_FILE.test(file)) continue;
        const matches = line.match(pattern);
        if (!matches) continue;
        if (isAllowed(file, line)) continue;
        findings.push({
          file,
          line: index + 1,
          kind: id,
          level: TEST_FILE.test(file) ? "warn" : level,
          text: line.trim().slice(0, 160),
        });
      }
    }
  }
}

const errors = findings.filter((finding) => finding.level === "error");
const warnings = findings.filter((finding) => finding.level === "warn");

if (errors.length > 0) {
  console.error(`需要修复: ${errors.length}`);
  for (const finding of errors) {
    console.error(`  ${finding.file}:${finding.line}  [${finding.kind}]  ${finding.text}`);
  }
}
if (warnings.length > 0) {
  console.log(`需要确认（测试夹具或保留的上游链接）: ${warnings.length}`);
  for (const finding of warnings) {
    console.log(`  ${finding.file}:${finding.line}  [${finding.kind}]  ${finding.text}`);
  }
}
if (errors.length > 0) process.exitCode = 1;
else console.log("品牌巡检通过。");
