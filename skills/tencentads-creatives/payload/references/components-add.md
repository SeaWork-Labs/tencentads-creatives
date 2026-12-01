# 创建创意组件 (components/add)

调用 `POST /v3.0/components/add` 创建一个可复用的创意组件（如品牌形象、视频、图片、图集、按钮、文案等）。创建成功后返回 `component_id`，可作为**"库组件"**填入 `creative_components.<slot>.[{ "component_id": <id> }]` 使用。

## 请求参数

### 必需参数

| 参数名 | 类型 | 说明 |
|--------|------|------|
| account_id | integer | 广告主账号 ID |
| component_type | enum | 组件类型，如 `BRAND` / `VIDEO` / `IMAGE` / `IMAGE_LIST_1X1_9` / `MARKETING` / `DESCRIPTION` |
| component_value | struct | 组件内容，结构为 `{ <key>: { value: { ... } } }`。`key` 与 `component_type` 一一对应（如 `brand` / `video` / `image` / `image_list` / `description`），VIDEO 和 IMAGE **必须**使用嵌套结构 |

### 可选参数

| 参数名 | 类型 | 说明 |
|--------|------|------|
| component_sub_type | enum | 组件子类型，如 `BRAND_WECHAT_CHANNEL` / `VIDEO_16X9` / `IMAGE_16X9` / `ACTION_BUTTON` / `SHOP_IMAGE` / `LABEL` / `SHOW_DATA` / `FLOATING_ZONE` |
| component_custom_name | string | 自定义组件名（便于后续检索），未提供时由后端自动命名 |

## 响应核心字段

| 字段名 | 类型 | 说明 |
|--------|------|------|
| component_id | int64 | 新创建组件的唯一 ID，填入 `creative_components` 使用 |
| component_type | enum | 后端确认的组件类型 |
| component_sub_type | enum | 后端确认的组件子类型（未传时后端自行推断） |

## component_value 结构规则

`component_value` 的顶层 key 必须与 `component_type` 对应（不区分大小写，但推荐小写）：

| component_type | component_value 顶层 key | value 结构示例 |
|----------------|-------------------------|---------------|
| BRAND | brand | `{ jump_info: { page_type, page_spec } }` |
| VIDEO | video | `{ video_id, cover_id? }` |
| IMAGE | image | `{ image_id }` |
| IMAGE_LIST_* | image_list | `{ list: [{ image_id }, { image_id }] }` |
| DESCRIPTION | description | `{ content: "文案" }` |
| MARKETING（ACTION_BUTTON） | action_button | `{ button_text, jump_info? }` |
| MARKETING（SHOP_IMAGE） | shop_image | `{ image_id }` |
| MARKETING（LABEL） | label | `{ label_content }` |
| MARKETING（SHOW_DATA） | show_data | `{ conversion_data_type }` |
| MARKETING（FLOATING_ZONE） | floating_zone | `{ floating_zone_type, image_spec?, title?, desc? }` |

> **⚠️ 常见错误**：VIDEO / IMAGE 传成扁平结构（如 `{ "video_id": "xxx" }`）会被脚本层拦截。正确格式为 `{ video: { value: { video_id: "xxx" } } }`；`add-component.mjs` 提供**快捷模式**：直接传 `video_id` / `image_id` / `image_ids` / `wechat_channels_username` 等顶层字段，脚本自动构造 `component_value`。

## 快捷模式（脚本层能力）

| 快捷字段 | 触发条件 | 生成的 component_value |
|---------|---------|----------------------|
| `wechat_channels_username` | component_type=BRAND, 传入 `v2_xxx@finder` 格式 | `{ brand: { value: { jump_info: { ... wechat_channels_profile_spec.username } } } }` |
| `image_id` | component_type=IMAGE | `{ image: { value: { image_id } } }` |
| `image_ids` | component_type 以 `IMAGE_LIST` 开头 | `{ image_list: { value: { list: [{ image_id }, ...] } } }` |
| `video_id` (+ `cover_id`) | component_type=VIDEO | `{ video: { value: { video_id, cover_id? } } }` |
| `button_text` (+ `button_page_type`) | component_type=MARKETING, sub_type=ACTION_BUTTON | `{ action_button: { value: { button_text, jump_info? } } }` |
| `content` | component_type=DESCRIPTION | `{ description: { value: { content } } }` |
| `shop_image_id` | component_type=MARKETING, sub_type=SHOP_IMAGE | `{ shop_image: { value: { image_id } } }` |
| `label_content` | component_type=MARKETING, sub_type=LABEL | `{ label: { value: { label_content } } }` |
| `conversion_data_type` | component_type=MARKETING, sub_type=SHOW_DATA | `{ show_data: { value: { conversion_data_type } } }` |
| `floating_zone_type` | component_type=MARKETING, sub_type 含 FLOATING_ZONE | `{ floating_zone: { value: { floating_zone_type, image_spec?, title?, desc? } } }` |

## 限制

- **组件内容不可变**：`component_value` 一旦创建就不可修改。如果需要"修改"某个组件的内容，只能**新建一个新组件**（`component_id` 会变化），然后用新的 `component_id` 替换创意中对旧组件的引用（走 `dynamic_creatives/update`）。
- **VIDEO / IMAGE 必须使用嵌套结构**：传扁平结构（如 `{ "video_id": "xxx" }`）会被脚本层拦截，请使用**快捷模式**（顶层直接传 `video_id` / `image_id` / `image_ids`）或严格按 `{ <slot>: { value: { ... } } }` 嵌套格式传入。
- 品牌组件的 `wechat_channels_username` 必须是 `v2_xxx@finder` 格式；`export/xxx` 格式仅用于创意运行时的账号绑定，无法用于创建品牌组件。
- 视频类组件的 `video_id` 必须已在素材库中且转码完成（`system_status = MEDIA_STATUS_VALID`），可用 `get-videos.mjs` 查询。

## 相关脚本与文档

- `scripts/add-component.mjs` — 本接口的封装脚本（支持快捷模式）
- [components-get.md](components-get.md) — 组件查询接口，`component_id` 生成后可复用
- [creative-components.md](creative-components.md) — 组件在 `creative_components` 中的完整使用规则
- [component-depends-get.md](component-depends-get.md) — 组件字段联动约束查询
