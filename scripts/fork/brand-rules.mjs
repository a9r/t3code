// ek fork 的品牌规则：巡检（brand-check）与应用（apply-brand）共用这一份，
// 避免两边规则漂移。改品牌行为时只改这里。

import * as NodeFSP from "node:fs/promises";
import * as NodePath from "node:path";
import * as NodeURL from "node:url";

export const ROOT = NodePath.resolve(
  NodePath.dirname(NodeURL.fileURLToPath(import.meta.url)),
  "../..",
);

// 巡检范围：参与构建、会进入用户视野的源码目录。
export const CHECK_ROOTS = [
  "apps/web/src",
  "apps/web/public",
  "apps/web/index.html",
  "apps/mobile/src",
  "apps/mobile/assets",
  "apps/mobile/app.config.ts",
  "apps/desktop/src",
  "apps/desktop/resources",
  "apps/desktop/electron-builder.config.cjs",
  "apps/server/src",
  "packages",
  ".github/workflows",
];

// 应用范围比巡检宽：构建脚本、各 app 配置、图标源文件里的品牌也要一起改。
// apps/marketing 刻意排除：它展示上游站点内容，不属于本 fork 的产品面。
export const APPLY_ROOTS = [
  "apps/web",
  "apps/mobile",
  "apps/mobile-nitro",
  "apps/desktop",
  "apps/server",
  "packages",
  "scripts",
  "assets",
  ".github/workflows",
];

export const EXTENSIONS = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
  ".json",
  ".html",
  ".xml",
  ".yml",
  ".yaml",
  ".svg",
  ".txt",
]);

// android/ 与 ios/ 是 prebuild 产物，品牌由 app.config.ts 驱动。
export const SKIP_DIRECTORIES = new Set([
  "node_modules",
  "dist",
  "dist-electron",
  "build",
  "coverage",
  ".turbo",
  "android",
  "ios",
]);

export const TEST_FILE = /(\.test\.|\.spec\.|\.testkit\.|\.fixture\.)/;

// 巡检的三种模式；t3.codes 只提示，不自动改。
export const PATTERNS = [
  { id: "old-brand", pattern: /\bT3 Code\b/g, level: "error" },
  { id: "old-package-id", pattern: /com\.t3tools\.t3code/g, level: "error" },
  { id: "upstream-domain", pattern: /\bt3\.codes\b/g, level: "warn" },
];

// 按顺序执行；`T3 Code` 必须先于裸 `T3`，否则会得到 “ek Code”。
// `ek` 读作元音开头，替换后要顺手修正英文冠词。
export const BRAND_RULES = [
  { pattern: /com\.t3tools\.t3code/g, replacement: "com.ek.app" },
  { pattern: /com\.t3tools\.T3Code/g, replacement: "com.ek.app" },
  { pattern: /\bT3 Code\b/g, replacement: "ek" },
  // URL/表单编码里的品牌名（标识里没有空格，前面的规则匹配不到）。
  { pattern: /T3\+Code\b/g, replacement: "ek" },
  { pattern: /T3%20Code\b/g, replacement: "ek" },
  // 连字符包住的是协议字段与产物名（T3-Code.AppImage、T3-Mode-Limit、T3-Thread-Id），不能改；
  // 点号后接大写字母的是域名（测试里的 CLERK.T3.CODES）；T3 Chat 是上游付费服务名。
  { pattern: /(?<![\w-])T3(?![\w-])(?! Chat)(?!\.[A-Z]{2,})/g, replacement: "ek" },
  { pattern: /\bA ek\b/g, replacement: "An ek" },
  { pattern: /\ba ek\b/g, replacement: "an ek" },
  // 字符串里的换行是转义序列（`\n`），`a` 前面因此没有词边界。
  { pattern: /(\\r?\\n)A ek\b/g, replacement: "$1An ek" },
  { pattern: /(\\r?\\n)a ek\b/g, replacement: "$1an ek" },
];

// 这些位置保留上游原文是刻意的；每条都要写明原因，避免后来者“顺手修好”。
export const ALLOW = [
  {
    file: /apps\/desktop\/src\/app\/(DesktopUserData|DesktopLegacyLocalStorage)\.(test\.)?ts$/,
    reason: "旧版本用户数据目录名，用于识别已有安装",
  },
  {
    file: /apps\/desktop\/src\/app\/DesktopAppIdentity\.test\.ts$/,
    match: /T3 Code\.app|Effect\.succeed\("T3 Code"\)|legacyPathExists|Alpha\|Dev/,
    reason: "测试夹具里的历史安装路径、Electron 名称与旧目录正则",
  },
  {
    file: /apps\/desktop\/src\/app\/DesktopCliShim\.ts$/,
    match: /Written by T3 Code/,
    reason: "上游写过的旧 launcher 标识，升级时要接管它",
  },
  {
    file: /apps\/desktop\/gnome-extension\//,
    reason: "GNOME 截图扩展注册的 D-Bus 服务名，与上游安装形态保持一致",
  },
  {
    file: /packages\/source-control-github\/src\/shared\/definition\.ts$/,
    reason: "上游注册的 GitHub App 名称与安装链接",
  },
  {
    file: /apps\/server\/src\/provider\/CodexProvider\.ts$/,
    match: /CODEX_CLIENT_NAME/,
    reason: "发给 Codex 的客户端标识，不属于界面文案",
  },
  {
    file: /apps\/server\/src\/provider\/CodexChatGptAuth\.ts$/,
    match: /agent_name_hint/,
    reason: "ChatGPT 登录参数，不属于界面文案",
  },
  {
    file: /apps\/server\/src\/textGeneration\/CodexTextGeneration\.test\.ts$/,
    reason: "断言 codex exec 的 originator 协议标识",
  },
  {
    file: /apps\/server\/src\/provider\/CodexChatGptAuth\.test\.ts$/,
    reason: "ChatGPT 登录参数断言，与浏览器发送的协议值保持一致",
  },
  {
    file: /packages\/contracts\/src\/orchestrationV2(\.test)?\.ts$|apps\/server\/src\/orchestration-v2\/ProviderTurnControlService\.test\.ts$/,
    match: /sent this message, not the user/,
    reason: "委派消息前缀原样写入模型输入，回放夹具逐字比对",
  },
  {
    file: /packages\/provider-muse\/src\/server\/sdk\.ts$/,
    match: /clientInfo/,
    reason: "Muse 握手身份；回放夹具逐帧比对上游客户端标识",
  },
  {
    file: /apps\/server\/scripts\/acp-mock-agent\.ts$/,
    reason: "ACP 模拟提供方的协议流量，与 Adapters 测试夹具逐字段比对",
  },
  {
    file: /apps\/server\/src\/speech\/SpeechService\.test\.ts$/,
    reason: "语音规整用例按拼读匹配词条，T3 Code 只是测试输入",
  },
  {
    file: /apps\/server\/src\/workflows\/WorkflowRuntime(\.test)?\.ts$/,
    reason: "workflow DSL 注入的全局名 T3，属于用户脚本 API",
  },
  {
    file: /apps\/server\/src\/cli\/update\.ts$/,
    match: /上游/,
    reason: "fork 自己的中文注释，说明上游发布通道",
  },
  {
    file: /packages\/shared\/src\/paletteSearch\.test\.ts$/,
    reason: "搜索排序用例依赖 T3 Code 字面量",
  },
  {
    file: /packages\/shared\/src\/t3McpToolPresentation\.test\.ts$/,
    match: /"T3 Code "/,
    reason: "提供方给工具加的展示前缀，走的是上游协议名",
  },
  {
    file: /apps\/server\/src\/(triage\/|orchestration-v2\/Adapters\/|mcp\/toolkits\/)/,
    reason: "模型提示词与工具描述，不属于界面文案；测试里断言外部错误文案的行手工跟随品牌",
  },
  {
    file: /packages\/provider-core\/src\/server\/(orchestrationInstructions|runtimeInstructions|textGenerationPrompts)\.ts$/,
    reason: "模型提示词，不属于界面文案",
  },
  {
    file: /packages\/provider-testing\/|packages\/provider-acp-registry\/src\/server\/adapter\.ts$/,
    reason: "测试夹具与说明上游安装包名称的注释",
  },
  {
    file: /apps\/desktop\/src\/updates\/DesktopUpdatePolicy\.ts$|apps\/server\/src\/telemetry\/AnalyticsService\.ts$/,
    reason: "说明上游行为的注释与 fork 不会使用的发布流水线",
  },
  {
    file: /\.github\/workflows\/release\.yml$/,
    match: /T3 Code/,
    reason: "fork 不会使用的上游发布流水线，保留其名称与说明",
  },
  {
    file: /apps\/web\/src\/branding\.ts$|apps\/web\/src\/legalLinks\.ts$/,
    match: /t3\.codes/,
    reason: "上游仍有效的下载、移动端与隐私政策链接",
  },
];

export const isAllowed = (relative, line) =>
  ALLOW.some(
    (entry) => entry.file.test(relative) && (entry.match === undefined || entry.match.test(line)),
  );

export const isTranslationCatalog = (relative) => /\/i18n\/translations\//.test(relative);

export async function* walk(relative) {
  const absolute = NodePath.join(ROOT, relative);
  let entries;
  try {
    entries = await NodeFSP.readdir(absolute, { withFileTypes: true });
  } catch {
    // 单文件根，或本 fork 里不存在的可选路径。
    if (EXTENSIONS.has(NodePath.extname(absolute))) yield relative;
    return;
  }
  for (const entry of entries) {
    if (SKIP_DIRECTORIES.has(entry.name)) continue;
    const child = NodePath.join(relative, entry.name);
    if (entry.isDirectory()) yield* walk(child);
    else if (EXTENSIONS.has(NodePath.extname(entry.name))) yield child;
  }
}

// base64 里可能碰巧出现 `T3`，整行跳过，避免改坏内嵌图片。
export const applyBrandToLine = (line) => {
  if (line.includes("base64,")) return line;
  let result = line;
  for (const { pattern, replacement } of BRAND_RULES) result = result.replace(pattern, replacement);
  return result;
};
