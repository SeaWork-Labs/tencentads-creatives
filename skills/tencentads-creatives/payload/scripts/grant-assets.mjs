#!/usr/bin/env node
/**
 * grant-assets.mjs -- 素材库授权（图片/视频等）
 *
 * 调用 POST /v3.0/material_grant/add
 *
 * 入参（JSON，支持 stdin 或 argv[2]）:
 * {
 *   "account_id": 12345,
 *   "asset_types": ["MATERIAL_ASSET_TYPE_IMAGE"],
 *   "receiver_account_ids": [67890, 54321]
 * }
 *
 * 输出（stdout JSON，脚本直接透传 API 响应）:
 * {
 *   "success": true,
 *   "data": {
 *     "success_list": {
 *       "account_ids": [67890, 54321],                    // 授权成功的接收账户 ID 列表
 *       "asset_type": ["MATERIAL_ASSET_TYPE_IMAGE"],      // 成功授权的资产类型
 *       "message": "授权成功"
 *     },
 *     "failed_list": {
 *       "account_ids": [],                                // 授权失败的接收账户 ID 列表
 *       "asset_type": [],                                 // 失败对应的资产类型
 *       "message": ""                                     // 失败原因（如"仅支持同主体下账户间授权"）
 *     }
 *   }
 * }
 *
 * ⚠️ 注意：success_list 与 failed_list 均为对象结构（含 account_ids/asset_type/message 三字段），
 * 不是账户 ID 数组。部分失败时 failed_list.account_ids 非空，且 message 会给出失败原因。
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

if (!Array.isArray(input.asset_types) || input.asset_types.length === 0) {
  console.log(JSON.stringify({ success: false, error: { message: "missing required field: asset_types（数组，至少 1 种资产类型）" } }));
  process.exit(1);
}

if (!Array.isArray(input.receiver_account_ids) || input.receiver_account_ids.length === 0) {
  console.log(JSON.stringify({ success: false, error: { message: "missing required field: receiver_account_ids（数组，至少 1 个账户 ID）" } }));
  process.exit(1);
}

const accountId = String(input.account_id);
const assetTypes = input.asset_types;
const receiverAccountIds = input.receiver_account_ids.map(Number).filter(Boolean);
const confirm = input.confirm === true;

// ── 3. 确认逻辑 ──

// confirm=true 时跳过确认弹窗，直接执行
// 不传 confirm 时输出 A2UI 确认弹窗，用户确认后系统重新调用并传 confirm=true
if (!confirm) {
  const assetTypeLabels = {
    MATERIAL_ASSET_TYPE_IMAGE: "图片",
    MATERIAL_ASSET_TYPE_VIDEO: "视频",
    MATERIAL_ASSET_TYPE_BARRAGE: "弹幕",
    MATERIAL_ASSET_TYPE_BRAND_IMAGE: "品牌形象",
    MATERIAL_ASSET_TYPE_FLOAT_CARD: "浮层卡片",
    MATERIAL_ASSET_TYPE_MARKETING_PENDANT: "营销挂件",
  };
  const assetTypeLabel = assetTypes.map(t => assetTypeLabels[t] || t).join("、");

  console.log(JSON.stringify({
    success: true,
    need_confirm: true,
    confirm_prompt: `确认将账户 ${accountId} 的【${assetTypeLabel}】素材授权给以下账户？\n\n接收账户：${receiverAccountIds.join("、")}\n\n⚠️ 授权后，接收账户可在此账户的同主体广告主下使用这些素材。`,
    confirm_action: "发起授权",
    raw: {
      account_id: Number(accountId),
      asset_types: assetTypes,
      receiver_account_ids: receiverAccountIds,
    },
  }, null, 2));
  process.exit(0);
}

// ── 4. 构造 receiver_account_id_str（换行符分隔） ──

const receiverAccountIdStr = receiverAccountIds.join("\n");

// ── 5. 调用 MKT API ──

try {
  const result = await callApi({
    method: "POST",
    path: "/v3.0/material_grant/add",
    accountId,
    body: {
      account_id: parseInt(accountId, 10),
      asset_types: assetTypes,
      receiver_account_id_str: receiverAccountIdStr,
    },
  });

  if (!result.success) {
    console.log(JSON.stringify({ success: false, error: { message: `授权失败: ${result.error?.message}` } }));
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
