#!/usr/bin/env node
// 把上游源码改造成 3k 版本：品牌文案、应用标识、语言裁剪，并重建 GT 目录。
// 同步流程：rebase 语义提交 → 本脚本 → 提交 → brand-check 与测试。
// 用法：node scripts/fork/apply-brand.mjs [--zh-from=<git-ref>]（回填中文的旧目录版本，默认 HEAD）

import * as NodeChildProcess from "node:child_process";
import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import {
  APPLY_ROOTS,
  ROOT,
  applyBrandToLine,
  isAllowed,
  isTranslationCatalog,
  walk,
} from "./brand-rules.mjs";

const APPS = ["apps/web", "apps/mobile", "apps/desktop"];
const CATALOG_MAPS = [
  "apps/desktop/src/i18n/messages.ts",
  "apps/mobile/src/i18n/I18nProvider.tsx",
  "apps/mobile-nitro/src/i18n/messages.ts",
];

const zhFromArg = process.argv.find((arg) => arg.startsWith("--zh-from="));
const zhFrom = zhFromArg?.slice("--zh-from=".length) ?? "HEAD";

const readAtRef = (path) => {
  const result = NodeChildProcess.spawnSync("git", ["show", `${zhFrom}:${path}`], {
    cwd: ROOT,
    encoding: "utf8",
  });
  return result.status === 0 ? result.stdout : undefined;
};

const brandFiles = async () => {
  const changed = [];
  for (const root of APPLY_ROOTS) {
    for await (const file of walk(root)) {
      if (isTranslationCatalog(file)) continue;
      // 同步工具自身描述的是“旧品牌”这个概念，不能被替换。
      if (file.startsWith("scripts/fork/")) continue;
      const absolute = NodePath.join(ROOT, file);
      let text;
      try {
        text = await NodeFSP.readFile(absolute, "utf8");
      } catch {
        continue;
      }
      const lines = text.split("\n");
      const next = lines.map((line) => (isAllowed(file, line) ? line : applyBrandToLine(line)));
      if (next.join("\n") === text) continue;
      await NodeFSP.writeFile(absolute, next.join("\n"));
      changed.push(file);
    }
  }
  return changed;
};

// 上游新增过 com.t3tools.t3code.metainfo.xml 的同目录资源时，文件名也要跟着改。
const renamePackageResources = async () => {
  const dir = NodePath.join(ROOT, "apps/desktop/resources/linux");
  let entries;
  try {
    entries = await NodeFSP.readdir(dir);
  } catch {
    return [];
  }
  const renamed = [];
  for (const entry of entries) {
    if (!entry.includes("com.t3tools.t3code")) continue;
    const target = entry.replaceAll("com.t3tools.t3code", "com.ek.app");
    await NodeFSP.rename(NodePath.join(dir, entry), NodePath.join(dir, target));
    renamed.push(`${entry} -> ${target}`);
  }
  return renamed;
};

const trimCatalogMap = async (file) => {
  const absolute = NodePath.join(ROOT, file);
  let text;
  try {
    text = await NodeFSP.readFile(absolute, "utf8");
  } catch {
    return false;
  }
  const lines = text.split("\n");
  const start = lines.findIndex((line) => /^const CATALOGS\b.*= \{$/.test(line.trim()));
  if (start === -1) return false;
  const end = lines.findIndex((line, index) => index > start && line.trim() === "};");
  if (end === -1) return false;
  const kept = [];
  for (let index = start + 1; index < end; index++) {
    const line = lines[index];
    const locale = line.match(/translations\/([A-Za-z-]+)\.json/)?.[1];
    if (locale !== undefined && locale !== "zh") {
      // 多行条目：上一行是 `"pt-BR": () =>` 时一起删掉。
      if (/^\s*(?:"[\w-]+"|[\w-]+): \(\) =>$/.test(kept.at(-1) ?? "")) kept.pop();
      continue;
    }
    kept.push(line);
  }
  const next = [...lines.slice(0, start + 1), ...kept, ...lines.slice(end)].join("\n");
  if (next === text) return false;
  await NodeFSP.writeFile(absolute, next);
  return true;
};

const trimLanguages = async () => {
  const touched = [];
  for (const app of APPS) {
    const configPath = NodePath.join(ROOT, app, "gt.config.json");
    const config = JSON.parse(await NodeFSP.readFile(configPath, "utf8"));
    config.locales = ["zh"];
    await NodeFSP.writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`);
    touched.push(`${app}/gt.config.json`);

    const translations = NodePath.join(ROOT, app, "src/i18n/translations");
    for (const entry of await NodeFSP.readdir(translations)) {
      if (entry === "en.json" || entry === "zh.json") continue;
      await NodeFSP.rm(NodePath.join(translations, entry), { recursive: true });
      touched.push(`${app}/src/i18n/translations/${entry}`);
    }
  }
  for (const file of CATALOG_MAPS) {
    if (await trimCatalogMap(file)) touched.push(file);
  }
  return touched;
};

const ensureLintProperNouns = async () => {
  const file = "oxlint-plugin-t3code/rules/no-untranslated-copy.ts";
  const absolute = NodePath.join(ROOT, file);
  const text = await NodeFSP.readFile(absolute, "utf8");
  if (text.includes('"3k Connect"')) return false;
  const marker = 'const PROPER_NOUNS = [\n  "T3 Code",\n  "T3 Connect",';
  if (!text.includes(marker)) {
    throw new Error(`${file}: 找不到 PROPER_NOUNS 的 T3 Code/T3 Connect 条目，请手动更新`);
  }
  await NodeFSP.writeFile(
    absolute,
    text.replace(
      marker,
      'const PROPER_NOUNS = [\n  "3k",\n  "3k Connect",\n  // T3 Chat is the upstream paid subscription that funds extra tunnels; keep its name.',
    ),
  );
  return true;
};

const readCatalog = async (path) => {
  try {
    return JSON.parse(await NodeFSP.readFile(NodePath.join(ROOT, path), "utf8"));
  } catch {
    return {};
  }
};

const runFmt = () => {
  const result = NodeChildProcess.spawnSync(NodePath.join(ROOT, "node_modules/.bin/vp"), ["fmt"], {
    cwd: ROOT,
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(`vp fmt 失败\n${result.stdout}${result.stderr}`);
  }
};

const regenerateCatalogs = async () => {
  const report = [];
  // GT 从格式化后的源码里抽文案；目录生成后也再格式化一次，保持与上游提交一致的排版。
  runFmt();
  for (const app of APPS) {
    const enPath = `${app}/src/i18n/translations/en.json`;
    const zhPath = `${app}/src/i18n/translations/zh.json`;
    const oldEnText = readAtRef(enPath);
    const oldZhText = readAtRef(zhPath);
    const oldEn = oldEnText === undefined ? {} : JSON.parse(oldEnText);
    const oldZh = oldZhText === undefined ? {} : JSON.parse(oldZhText);

    const zhByEnglish = new Map();
    for (const [key, english] of Object.entries(oldEn)) {
      const zh = oldZh[key];
      if (zh !== undefined) zhByEnglish.set(JSON.stringify(english), zh);
    }

    await NodeFSP.rm(NodePath.join(ROOT, enPath), { force: true });
    await NodeFSP.rm(NodePath.join(ROOT, zhPath), { force: true });

    const generated = NodeChildProcess.spawnSync(
      process.execPath,
      ["node_modules/gt/bin/main.js", "generate"],
      { cwd: NodePath.join(ROOT, app), encoding: "utf8" },
    );
    if (generated.status !== 0) {
      throw new Error(`${app}: gt generate 失败\n${generated.stdout}${generated.stderr}`);
    }

    const en = await readCatalog(enPath);
    const zh = await readCatalog(zhPath);
    let restored = 0;
    for (const [key, english] of Object.entries(en)) {
      const previous = zhByEnglish.get(JSON.stringify(english));
      // generate 会把缺失的键写成英文源文；有旧译文就覆盖回去。
      if (previous !== undefined) {
        zh[key] = previous;
        restored += 1;
      }
    }
    await NodeFSP.writeFile(NodePath.join(ROOT, zhPath), `${JSON.stringify(zh, null, 2)}\n`);
    report.push(`${app}: ${Object.keys(en).length} keys, 回填中文 ${restored}`);
  }
  runFmt();
  return report;
};

const changed = await brandFiles();
const renamed = await renamePackageResources();
const trimmed = await trimLanguages();
const lintNouns = await ensureLintProperNouns();
const catalogs = await regenerateCatalogs();

console.log(`品牌替换：${changed.length} 个文件`);
if (renamed.length > 0) console.log(`资源重命名：${renamed.join(", ")}`);
console.log(`语言裁剪：${trimmed.length} 项`);
if (lintNouns) console.log("lint 品牌清单：已更新");
for (const line of catalogs) console.log(`目录：${line}`);
