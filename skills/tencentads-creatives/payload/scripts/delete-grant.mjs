#!/usr/bin/env node
/**
 * delete-grant.mjs -- 取消素材授权
 *
 * 调用 POST /v3.0/material_grant/delete
 *
 * 入参（JSON，支持 stdin 或 argv[2]）:
 * {
 *   "account_id": 12345,
 *   "grant_ids": [98765, 98766],
 *   "confirm": true  // 可选，传 true 时跳过确认弹窗直接执行
 * }
 *
 * 输出（stdout JSON）:
 * {
 *   "success": true,
 *   "account_id": 12345,
 *   "deleted_count": 2,
 *   "grant_ids": [98765, 98766],
 *   "message": "取消授权成功，共取消 2 条"
 * }
 *
 * ⚠️ 注意：API 响应 data 为空对象（IGrantAssetsDeleteRspData 无字段），
 * 脚本根据请求参数自行构造输出（HTTP 2xx + code=0 即视为成功）。
 *
 * ⚠️ 取消授权不可逆，调用前须确认。
 */

import { callApi } from "tencentads-cli";

// ── 1. 参数解析 ──

let input;
try {
  const raw = process.argv[2] != null
    ? process.argv[2]
    : await new Promise(res => {
        let buf = "";
        process.stdin.setEncoding("utf8");
        process.stdin.on("data", d => (buf += d));
        process.stdin.on("end", () => res(buf.trim()));
      });
  if (!raw) throw new Error("缺少入参，请传入完整的 JSON 参数或通过 stdin 传入");
  input = JSON.parse(raw);
} catch (err) {
  console.log(JSON.stringify({ success: false, error: { message: `参数解析失败: ${err.message}。请检查：1) JSON 参数是否完整；2) 引号转义是否适配当前终端（Windows CMD 用双引号+反斜杠转义，PowerShell 5.x 须加 --% 或用 \`" 组合转义，Bash/Zsh/Git Bash 用单引号包裹）` } }));
  process.exit(1);
}

// ── 2. 必填字段校验 ──

if (input.account_id == null || input.account_id === "") {
  console.log(JSON.stringify({ success: false, error: { message: "missing required field: account_id" } }));
  process.exit(1);
}

if (!Array.isArray(input.grant_ids) || input.grant_ids.length === 0) {
  console.log(JSON.stringify({ success: false, error: { message: "missing required field: grant_ids（数组，至少 1 个授权记录 ID）" } }));
  process.exit(1);
}

const accountId = String(input.account_id);
const grantIds = input.grant_ids.map(Number).filter(Boolean);
const deletedCount = grantIds.length;
const confirm = input.confirm === true;

// ── 3. 确认逻辑 ──

if (!confirm) {
  console.log(JSON.stringify({
    success: true,
    need_confirm: true,
    confirm_prompt: `确认取消以下素材授权记录？\n\n授权记录 ID：${grantIds.join("、")}\n\n⚠️ 取消授权后，接收账户将无法继续使用该素材，此操作不可撤销。`,
    confirm_action: "取消授权",
    raw: {
      account_id: Number(accountId),
      grant_ids: grantIds,
    },
  }, null, 2));
  process.exit(0);
}

// ── 4. 调用 MKT API ──

try {
  const result = await callApi({
    method: "POST",
    path: "/v3.0/material_grant/delete",
    accountId,
    body: {
      account_id: parseInt(accountId, 10),
      grant_ids: grantIds,
    },
  });

  // API 响应 data 为空对象，根据 HTTP 状态码判断是否成功
  if (result.success) {
    console.log(JSON.stringify({
      success: true,
      account_id: Number(accountId),
      deleted_count: deletedCount,
      grant_ids: grantIds,
      message: `取消授权成功，共取消 ${deletedCount} 条`,
    }, null, 2));
  } else {
    console.log(JSON.stringify({
      success: false,
      account_id: Number(accountId),
      deleted_count: 0,
      error: {
        code: result.data?.code,
        message: result.data?.message || "取消授权失败",
        message_cn: result.data?.message_cn || "",
        trace_id: result.data?.trace_id,
      },
    }, null, 2));
    process.exit(1);
  }

} catch (err) {
  console.log(JSON.stringify({
    success: false,
    account_id: Number(accountId),
    deleted_count: 0,
    error: {
      message: err.message || String(err),
      code: err.code,
      message_cn: err.message_cn,
      trace_id: err.trace_id,
    },
  }, null, 2));
  process.exit(1);
}
