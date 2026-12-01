#!/usr/bin/env node
/**
 * get-grant-receiver.mjs -- 查询素材授权列表（“我授权给了谁”）
 *
 * 调用 GET /v3.0/material_grant_receiver/get
 *
 * 入参（JSON，支持 stdin 或 argv[2]）:
 * {
 *   "account_id": 12345,                            // 本账户（作为授权发起方）ID
 *   "asset_type": "MATERIAL_ASSET_TYPE_IMAGE",     // 可选，按资产类型筛选
 *   "fuzzy_name": "某某"                            // 可选，按接收方账户名模糊搜索
 * }
 *
 * 输出（stdout JSON，脚本直接透传 API 响应）:
 * {
 *   "success": true,
 *   "data": {
 *     "list": [
 *       {
 *         "grant_id": 174185116,                                   // 授权记录 ID，可用于 delete-grant
 *         "account_id": 39372043,                                  // 接收方账户 ID
 *         "account_name": "某某接收账户",
 *         "business_id": 51316448,                                 // 接收方所属主体 ID（如有）
 *         "business_name": "某某接收方主体名",
 *         "grant_scope": "ACCOUNT",                                // 授权范围
 *         "asset_type": "MATERIAL_ASSET_TYPE_IMAGE",              // 资产类型
 *         "target_account_type": "",                               // 目标账户类型（如有）
 *         "grant_time": "2026-07-08 17:46:51"
 *       }
 *     ],
 *     "page_info": null
 *   }
 * }
 *
 * ⚠️ 注意：此接口返回的是"本账户作为授权发起方"的记录（即"我授权给了谁"），
 * list[].account_id 是接收方的账户 ID，并携带 grant_id，可供 delete-grant.mjs 取消授权使用。
 * 相比 initiator 接口，本接口返回**完整的授权明细**
 * （含 grant_id、asset_type、grant_time、grant_scope、business_id/name 等）。
 *
 * 如需查询"谁给我授权了"（仅需知道谁授权给了本账户），请使用 get-grant-initiator.mjs
 * （返回字段更简洁，仅账户维度，不含 grant_id 与授权明细）。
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

const accountId = String(input.account_id);

// ── 3. 构造查询参数 ──

const params = {
  account_id: parseInt(accountId, 10),
};

if (input.asset_type) {
  params.asset_type = input.asset_type;
}
if (input.fuzzy_name) {
  params.fuzzy_name = input.fuzzy_name;
}

// ── 4. 调用 MKT API ──

try {
  const result = await callApi({
    method: "GET",
    path: "/v3.0/material_grant_receiver/get",
    accountId,
    params,
  });

  if (!result.success) {
    console.log(JSON.stringify({ success: false, error: { message: `查询素材授权列表失败: ${result.error?.message}` } }));
    process.exit(1);
  }

  console.log(JSON.stringify(result, null, 2));
} catch (err) {
  console.log(JSON.stringify({
    success: false,
    account_id: Number(accountId),
    error: {
      message: err.message || String(err),
      code: err.code,
      message_cn: err.message_cn,
      trace_id: err.trace_id,
    },
  }, null, 2));
  process.exit(1);
}
