#!/usr/bin/env node
/**
 * get-grant-initiator.mjs -- 查询素材授权列表（“谁给我授权了”）
 *
 * 调用 GET /v3.0/material_grant_initiator/get
 *
 * 入参（JSON，支持 stdin 或 argv[2]）:
 * {
 *   "account_id": 12345,                          // 本账户（作为授权接收方）ID
 *   "asset_type": "MATERIAL_ASSET_TYPE_IMAGE"     // 可选，按资产类型筛选
 * }
 *
 * 输出（stdout JSON，脚本直接透传 API 响应）:
 * {
 *   "success": true,
 *   "data": {
 *     "list": [
 *       {
 *         "account_id": 14263801,                                  // 发起授权方账户 ID
 *         "organization_id": 0,                                    // 发起方所属组织 ID（无则为 0）
 *         "account_name": "某某发起方账户",
 *         "owner_account_type": "ACCOUNT_TYPE_ADVERTISER"         // 发起方账户类型（广告主/代理商等）
 *       }
 *     ],
 *     "page_info": {
 *       "page": 1,
 *       "page_size": 6,
 *       "total_number": 6,
 *       "total_page": 1
 *     }
 *   }
 * }
 *
 * ⚠️ 注意：此接口返回的是"本账户作为授权接收方"的记录（即"谁给我授权了"），
 * list[].account_id 是发起授权方的账户 ID。返回字段较为简洁（仅账户维度），
 * **不携带 grant_id、asset_type、grant_time 等授权明细字段**。
 *
 * 如需查询"我授权给了谁"（含可用于取消授权的 grant_id、grant_time、asset_type 等明细），
 * 请使用 get-grant-receiver.mjs（返回字段结构与本接口不同）。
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

// ── 4. 调用 MKT API ──

try {
  const result = await callApi({
    method: "GET",
    path: "/v3.0/material_grant_initiator/get",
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
