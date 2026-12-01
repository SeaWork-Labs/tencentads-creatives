# 素材授权接口 (material_grant/*)

素材授权接口用于将账户下的素材（图片、视频等）授权给其他账户使用，或查询授权关系。

## 接口清单

| 接口 | 方法 | 说明 |
|------|------|------|
| `/v3.0/material_grant/add` | POST | 发起素材授权（本账户 → 接收账户） |
| `/v3.0/material_grant/delete` | POST | 取消已发起的素材授权 |
| `/v3.0/material_grant_initiator/get` | GET | 查询“谁给我授权了”（本账户作为授权接收方，仅返回发起方账户信息） |
| `/v3.0/material_grant_receiver/get` | GET | 查询“我授权给了谁”（本账户作为授权发起方，返回完整授权明细，含 `grant_id`） |
---

## 二次确认流程（grant-assets / delete-grant 通用）

`grant-assets.mjs` 与 `delete-grant.mjs` 均为**写操作**，脚本层默认走 **`need_confirm`** 二次确认流程，Agent 无需自行拼接确认文案：

1. **首次调用**（未传 `confirm`）：脚本仅返回 `need_confirm: true` 的 A2UI 确认弹窗描述，**不实际调用 API**
2. **用户确认后**：系统自动重调脚本并附带 `confirm: true`，此时才真正调用 `/v3.0/material_grant/add` 或 `/v3.0/material_grant/delete`

> ⚠️ 若发现调用没有产生预期效果，先检查响应是否包含 `need_confirm`——多数情况是尚未走完确认流程。

## 典型使用流程

```bash
# 1. 发起授权（用户确认后系统自动重调并附带 confirm:true）
node scripts/grant-assets.mjs '{"account_id":12345,"asset_types":["MATERIAL_ASSET_TYPE_IMAGE","MATERIAL_ASSET_TYPE_VIDEO"],"receiver_account_ids":[67890,54321]}'

# 2a. 查询"谁给我授权了"（仅返回发起方账户基础信息）
node scripts/get-grant-initiator.mjs '{"account_id":12345}'

# 2b. 查询"我授权给了谁"（返回完整授权明细，含 grant_id）
node scripts/get-grant-receiver.mjs '{"account_id":12345}'

# 3. 取消授权（先从 2b 拿到 grant_id）
node scripts/delete-grant.mjs '{"account_id":12345,"grant_ids":[98765,98766]}'
```

## 关键约束

- **仅支持同主体下账户间授权**：跨主体会被 API 拒绝，脚本层无法预校验，需引导用户自查
- **`initiator/get` 与 `receiver/get` 字段结构完全不同**：详见下方各节的响应字段与差异对比表
- **取消授权不可逆**：取消后接收账户无法继续使用相关素材，如需恢复需接收账户重新走完整确认流程

---

## 1. material_grant/add — 发起素材授权

### 请求参数

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| account_id | integer | 是 | 发起授权方的账户 ID |
| asset_types | enum[] | 是 | 授权的资产类型列表（详见下方枚举） |
| receiver_account_id_str | string | 是 | 接收方账户 ID 列表，使用换行符 `\n` 分隔多个 ID |

> 脚本层 `grant-assets.mjs` 接收 `receiver_account_ids` 数组，内部会自动拼接为 `receiver_account_id_str`。

### 响应字段

脚本层 `grant-assets.mjs` 直接透传 API 响应，顶层结构为 `{ success: boolean, data: { success_list, failed_list } }`。

| 字段路径 | 类型 | 说明 |
|---------|------|------|
| data.success_list.account_ids | integer[] | 授权**成功**的接收账户 ID 列表 |
| data.success_list.asset_type | string[] | 成功授权的资产类型列表（与 account_ids 对应） |
| data.success_list.message | string | 成功说明（如 `"授权成功"`） |
| data.failed_list.account_ids | integer[] | 授权**失败**的接收账户 ID 列表 |
| data.failed_list.asset_type | string[] | 失败对应的资产类型列表 |
| data.failed_list.message | string | 失败原因说明（部分失败时给出） |

> ⚠️ `success_list` / `failed_list` 均为**对象**（含 `account_ids / asset_type / message` 三字段），**不是**账户 ID 数组。全部成功时 `failed_list.account_ids` 为空数组，`message` 为空串。

### 响应示例

```json
{
  "success": true,
  "data": {
    "success_list": {
      "account_ids": [39372043],
      "asset_type": ["MATERIAL_ASSET_TYPE_IMAGE"],
      "message": "授权成功"
    },
    "failed_list": {
      "account_ids": [],
      "asset_type": [],
      "message": ""
    }
  }
}
```

### 常见错误说明

- **仅支持同主体下账户间授权**：接收账户与发起账户必须为同一主体，跨主体授权会被拒绝
- **接收账户不存在**：接收账户 ID 不属于当前 CLI 登录用户可见的账户列表

### 限制

- 授权后接收账户可在**同主体**广告主下使用这些素材
- 已授权的素材不能被发起方直接删除；如需删除请先取消授权

---

## 2. material_grant/delete — 取消素材授权

### 请求参数

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| account_id | integer | 是 | 发起授权方的账户 ID（即当初发起授权的账户） |
| grant_ids | integer[] | 是 | 需要取消的授权记录 ID 列表 |

> `grant_id` 由 `material_grant_receiver/get`（“我授权给了谁”）返回，代表一条授权关系（发起方 → 接收方 → 素材类型）。

### 响应

脚本层 `delete-grant.mjs` 输出结构（基于请求参数自行构造，HTTP 2xx + `code=0` 视为成功）：

| 字段名 | 类型 | 说明 |
|--------|------|------|
| success | boolean | 是否取消成功 |
| account_id | integer | 发起授权方账户 ID |
| deleted_count | integer | 实际取消的授权记录数 |
| grant_ids | integer[] | 已取消的授权记录 ID 列表 |
| message | string | 结果说明（如 `"取消授权成功，共取消 N 条"`） |

> ⚠️ API 响应 `data` 为空对象（`IGrantAssetsDeleteRspData` 无字段），因此脚本层根据请求参数自行构造输出，非透传 API 响应。

### 响应示例

```json
{
  "success": true,
  "account_id": 39412855,
  "deleted_count": 1,
  "grant_ids": [174185116],
  "message": "取消授权成功，共取消 1 条"
}
```

### 注意

⚠️ **取消授权不可逆**：取消后接收账户将无法继续使用相关素材，重新授权需接收账户重新走完整确认流程。脚本层默认要求 `confirm=true` 才实际调用 API。

---

## 3. material_grant_initiator/get — 查询“谁给我授权了”

### 请求参数

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| account_id | integer | 是 | 本账户（作为授权接收方）账户 ID |
| asset_type | enum | 否 | 按资产类型筛选，不传则返回全部类型 |

### 响应核心字段

脚本层 `get-grant-initiator.mjs` 直接透传 API 响应，顶层结构为 `{ success: boolean, data: { list, page_info } }`。

| 字段路径 | 类型 | 说明 |
|---------|------|------|
| data.list[].account_id | integer | 发起方账户 ID |
| data.list[].organization_id | integer | 发起方所属组织 ID（无则为 0） |
| data.list[].account_name | string | 发起方账户名 |
| data.list[].owner_account_type | enum | 发起方账户类型（如 `ACCOUNT_TYPE_ADVERTISER`，详见底部枚举） |
| data.page_info.page | integer | 当前页码 |
| data.page_info.page_size | integer | 每页条数 |
| data.page_info.total_number | integer | 总记录数 |
| data.page_info.total_page | integer | 总页数 |

> ⚠️ 本接口返回的字段非常精简，**仅包含发起方账户基础信息**，**不包含** `grant_id`、`asset_type`、`grant_time`、`grant_scope`、`business_id/name` 等授权明细字段。若需获取授权明细，请改用 `material_grant_receiver/get`。

### 与 material_grant_receiver/get 的区别

两个接口的响应字段结构**完全不同**：

| 对比项 | initiator/get（本接口） | receiver/get |
|--------|---------------------------|--------------|
| 业务视角 | 本账户**接收**授权 → 列出发起方 | 本账户**发起**授权 → 列出接收方 |
| 返回字段 | 4 个基础字段（account_id / organization_id / account_name / owner_account_type） | 9 个完整明细字段（含 grant_id / asset_type / grant_time / grant_scope / business_id/name / target_account_type） |
| 包含 grant_id | ❌ 不包含 | ✅ 包含（可用于 delete-grant） |
| 包含资产类型信息 | ❌ 不包含 | ✅ 包含 `asset_type` |
| page_info | 具体分页信息（page/page_size/total_number/total_page） | 通常为 null |

### 响应示例

```json
{
  "success": true,
  "data": {
    "list": [
      {
        "account_id": 14263801,
        "organization_id": 0,
        "account_name": "测试8888",
        "owner_account_type": "ACCOUNT_TYPE_ADVERTISER"
      },
      {
        "account_id": 39369294,
        "organization_id": 0,
        "account_name": "第三方科技(北京)有限公司",
        "owner_account_type": "ACCOUNT_TYPE_ADVERTISER"
      }
    ],
    "page_info": {
      "page": 1,
      "page_size": 6,
      "total_number": 6,
      "total_page": 1
    }
  }
}
```

---

## 4. material_grant_receiver/get — 查询“我授权给了谁”

### 请求参数

| 参数名 | 类型 | 必填 | 说明 |
|--------|------|------|------|
| account_id | integer | 是 | 本账户（作为授权发起方）账户 ID |
| asset_type | enum | 否 | 按资产类型筛选 |
| fuzzy_name | string | 否 | 按接收方账户名模糊搜索 |

### 响应核心字段

脚本层 `get-grant-receiver.mjs` 直接透传 API 响应，顶层结构为 `{ success: boolean, data: { list, page_info } }`。

| 字段路径 | 类型 | 说明 |
|---------|------|------|
| data.list[].grant_id | integer | 授权记录 ID，用于 `material_grant/delete` |
| data.list[].account_id | integer | 接收方账户 ID |
| data.list[].account_name | string | 接收方账户名 |
| data.list[].business_id | integer | 接收方业务单元 ID（如有） |
| data.list[].business_name | string | 接收方业务单元名称（如有） |
| data.list[].grant_scope | enum | 授权范围（如 `ACCOUNT`） |
| data.list[].asset_type | enum | 素材资产类型 |
| data.list[].target_account_type | string | 目标账户类型（如有） |
| data.list[].grant_time | string | 授权时间（如 `"2026-07-08 17:46:51"`） |
| data.page_info | object\|null | 分页信息（如无则为 null） |

> ℹ️ 本接口与 `material_grant_initiator/get` 的**返回字段结构完全不同**：本接口返回完整授权明细（含 `grant_id` 与资产类型/时间等），initiator/get 仅返回发起方账户基础信息。两者适用于不同场景（前者取消授权/查看明细，后者快速列出发起方名单）。

### 响应示例

```json
{
  "success": true,
  "data": {
    "list": [
      {
        "grant_id": 174185116,
        "account_id": 39372043,
        "account_name": "第三方科技(北京)有限公司",
        "business_id": 51316448,
        "business_name": "第三方科技(北京)有限公司",
        "grant_scope": "ACCOUNT",
        "asset_type": "MATERIAL_ASSET_TYPE_IMAGE",
        "target_account_type": "",
        "grant_time": "2026-07-08 17:46:51"
      }
    ],
    "page_info": null
  }
}
```
---

## 资产类型枚举（asset_types / asset_type）

| 枚举值 | 中文名 | 适用场景 |
|--------|--------|---------|
| `MATERIAL_ASSET_TYPE_IMAGE` | 图片 | 素材库图片 |
| `MATERIAL_ASSET_TYPE_VIDEO` | 视频 | 素材库视频 |
| `MATERIAL_ASSET_TYPE_BARRAGE` | 弹幕 | 弹幕素材 |
| `MATERIAL_ASSET_TYPE_BRAND_IMAGE` | 品牌形象 | 品牌形象组件 |
| `MATERIAL_ASSET_TYPE_FLOAT_CARD` | 浮层卡片 | 浮层卡片组件 |
| `MATERIAL_ASSET_TYPE_MARKETING_PENDANT` | 营销挂件 | 营销挂件组件 |

## Owner 账户类型枚举（owner_account_type）

`material_grant_initiator/get` 返回的 `owner_account_type` 字段常见取值：

| 枚举值 | 说明 |
|--------|------|
| `ACCOUNT_TYPE_ADVERTISER` | 广告主账户 |
| `ACCOUNT_TYPE_AGENCY_BUSINESS_UNIT` | 服务商业务单元 |
| `ACCOUNT_TYPE_BUSINESS_UNIT` | 工作台业务单元 |

---

## 相关脚本

- `scripts/grant-assets.mjs` — 发起素材授权
- `scripts/delete-grant.mjs` — 取消素材授权
- `scripts/get-grant-initiator.mjs` — 查询“谁给我授权了”
- `scripts/get-grant-receiver.mjs` — 查询“我授权给了谁”（返回 `grant_id`，可供 delete-grant 使用）
