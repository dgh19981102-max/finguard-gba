#!/usr/bin/env node
/**
 * 零依赖 SCNet.AI 本机密钥与连通性自检脚本。
 * 读取项目根目录下的 .env.local，并向指定模型发送最小测试请求验证链路与推理字段。
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');
const ENV_LOCAL_PATH = path.join(PROJECT_ROOT, '.env.local');

/**
 * 解析 .env 格式文本，去除引号与首尾空白。
 */
function parseEnvContent(rawText) {
  const result = {};
  const lines = rawText.split(/\r?\n/);

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const line = trimmed.startsWith('export ') ? trimmed.slice(7).trim() : trimmed;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1).trim();
    }

    if (key) {
      result[key] = value;
    }
  }

  return result;
}

/**
 * 读取项目根目录下 .env.local 配置。
 */
function loadLocalEnv(envPath) {
  if (!fs.existsSync(envPath)) {
    return {};
  }
  const content = fs.readFileSync(envPath, 'utf8');
  return parseEnvContent(content);
}

/**
 * 判断密钥是否为空或仍为常见占位符。
 */
function isMissingOrPlaceholder(apiKey) {
  if (!apiKey) return true;
  const lower = apiKey.toLowerCase();
  return (
    lower === 'sk-xxx' ||
    lower === 'replace_me' ||
    lower.startsWith('your-') ||
    lower.startsWith('your_') ||
    lower.startsWith('<') ||
    lower.includes('paste_key_here')
  );
}

/**
 * 对 API Key 进行前后保留脱敏显示，避免终端日志泄露完整密钥。
 */
function maskApiKey(apiKey) {
  if (apiKey.length <= 10) return '***';
  return `${apiKey.slice(0, 4)}***${apiKey.slice(-4)}`;
}

/**
 * 规范化 OpenAI 兼容 Base URL（剥离末尾斜杠与可选的 /chat/completions）。
 */
function normalizeBaseUrl(baseUrl) {
  return (baseUrl || 'https://api.scnet.ai/api/llm/v1')
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/chat\/completions$/, '');
}

/**
 * 查询并打印当前密钥在 SCNet.AI 上实际可用的模型列表。
 */
async function listAvailableModels(baseUrl, apiKey) {
  const modelsUrl = `${baseUrl}/models`;
  console.log(`查询端点：${modelsUrl}`);

  const startedAt = Date.now();
  let response;
  try {
    response = await fetch(modelsUrl, {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(30000),
    });
  } catch (error) {
    console.error(`模型列表查询失败（耗时 ${Date.now() - startedAt} ms）：${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
    return;
  }

  const rawBody = await response.text();
  console.log(`HTTP 状态：${response.status}（耗时 ${Date.now() - startedAt} ms）`);

  if (!response.ok) {
    console.error(`接口返回异常：${rawBody.slice(0, 500)}`);
    process.exitCode = 1;
    return;
  }

  const data = JSON.parse(rawBody);
  const models = Array.isArray(data?.data) ? data.data.map((item) => item?.id).filter(Boolean) : [];
  console.log(`在线可用模型总数：${models.length}`);
  models.forEach((id, index) => {
    console.log(`  ${String(index + 1).padStart(2, ' ')}. ${id}`);
  });
}

async function main() {
  const fileEnv = loadLocalEnv(ENV_LOCAL_PATH);
  const getConfig = (name, fallback = '') =>
    (process.env[name]?.trim() || fileEnv[name] || fallback).trim();

  const apiKey = getConfig('SCNET_API_KEY');
  if (isMissingOrPlaceholder(apiKey)) {
    console.log('尚未填写有效的 SCNET_API_KEY。');
    console.log(`请打开本机文件：${ENV_LOCAL_PATH}`);
    console.log('将您在 SCNet.AI 后台申请的密钥粘贴到 SCNET_API_KEY= 后面并按 Ctrl+S 保存，例如：');
    console.log('  SCNET_API_KEY=sk-xxxxxxxxxxxxxxxx');
    console.log('保存后重新运行本脚本即可验证模型连通性（默认调用 DeepSeek-V4.1-Flash-1017）。');
    process.exit(0);
  }

  const baseUrl = normalizeBaseUrl(getConfig('SCNET_BASE_URL'));
  const arg = (process.argv[2] && process.argv[2].trim()) || '';

  console.log(`密钥已脱敏加载：${maskApiKey(apiKey)}`);

  if (arg === '--list') {
    await listAvailableModels(baseUrl, apiKey);
    return;
  }

  const endpointUrl = `${baseUrl}/chat/completions`;
  const targetModel = arg || getConfig('SCNET_FAST_MODEL', 'DeepSeek-V4.1-Flash-1017');

  console.log(`请求端点：${endpointUrl}`);
  console.log(`目标模型：${targetModel}`);

  const startedAt = Date.now();
  let response;
  try {
    response = await fetch(endpointUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: targetModel,
        messages: [{ role: 'user', content: '请仅回复 OK' }],
        max_tokens: 64,
        temperature: 0,
      }),
      signal: AbortSignal.timeout(30000),
    });
  } catch (error) {
    console.error(`网络请求失败（耗时 ${Date.now() - startedAt} ms）：${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
    return;
  }

  const latencyMs = Date.now() - startedAt;
  const rawBody = await response.text();
  console.log(`HTTP 状态：${response.status}（耗时 ${latencyMs} ms）`);

  if (!response.ok) {
    console.error(`接口返回异常：${rawBody.slice(0, 500)}`);
    process.exitCode = 1;
    return;
  }

  let data;
  try {
    data = JSON.parse(rawBody);
  } catch {
    console.error(`响应非合法 JSON：${rawBody.slice(0, 300)}`);
    process.exitCode = 1;
    return;
  }

  const message = data?.choices?.[0]?.message || {};
  const contentText = typeof message.content === 'string' ? message.content.trim() : JSON.stringify(message.content ?? '');
  const reasoning = typeof message.reasoning_content === 'string' ? message.reasoning_content : '';
  const usage = data?.usage || null;

  console.log(`实际返回模型：${data?.model || '(未返回)'}`);
  console.log(`回复 content：${contentText || '(空)'}`);
  if (reasoning) {
    const preview = reasoning.replace(/\s+/g, ' ').slice(0, 36);
    console.log(`思考链 reasoning_content：已返回（长度 ${reasoning.length} 字符，前瞻：${preview}${reasoning.length > 36 ? '...' : ''}）`);
  } else {
    console.log('思考链 reasoning_content：未返回');
  }
  console.log(`Token 统计 usage：${usage ? JSON.stringify(usage) : '(未返回)'}`);
}

main();
