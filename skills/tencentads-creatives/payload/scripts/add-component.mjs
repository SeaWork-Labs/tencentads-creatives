#!/usr/bin/env node
/**
 * add-component.mjs -- 创建创意组件
 *
 * 封装 POST /v3.0/components/add 接口。
 *
 * ⚠️ API 限制：组件内容不可变。此脚本仅支持创建新组件，
 * 如需"修改"组件内容，请直接新建一个组件（component_id 会变化），
 * 然后用新的 component_id 替换创意中对旧组件的引用。
 *
 * 入参: '<完整参数 JSON>'
 * 必填: account_id, component_type, component_value（或使用下方快捷模式）
 * 可选: component_sub_type, component_custom_name
 *
 * 示例入参（创建视频号品牌形象组件）:
 * {
 *   "account_id": "81496170",
 *   "component_type": "BRAND",
 *   "component_sub_type": "BRAND_WECHAT_CHANNEL",
 *   "component_value": {
 *     "brand": {
 *       "value": {
 *         "jump_info": {
 *           "page_type": "PAGE_TYPE_WECHAT_CHANNELS_PROFILE",
 *           "page_spec": {
 *             "wechat_channels_profile_spec": {
 *               "username": "v2_060000231003b20faec8c4e48a10c7d6ca02ef37b077c9c6ad799aa090e5c56d4b34fc5d25f3@finder"
 *             }
 *           }
 *         }
 *       }
 *     }
 *   }
 * }
 *
 * 简写入参（视频号品牌形象快捷创建）:
 * {
 *   "account_id": "81496170",
 *   "component_type": "BRAND",
 *   "component_sub_type": "BRAND_WECHAT_CHANNEL",
 *   "wechat_channels_username": "v2_060000...@finder"
 * }
 *
 * 简写入参（图片组件快捷创建）:
 * {
 *   "account_id": "81496170",
 *   "component_type": "IMAGE",
 *   "component_sub_type": "IMAGE_16X9",
 *   "image_id": "33665196887"
 * }
 *
 * 简写入参（视频组件快捷创建）:
 * {
 *   "account_id": "81496170",
 *   "component_type": "VIDEO",
 *   "component_sub_type": "VIDEO_16X9",
 *   "video_id": "35155852356",
 *   "cover_id": "35155852593"
 * }
 *
 * 输出（成功）:
 * {
 *   "success": true,
 *   "component_id": 1917480924359,
 *   "component_type": "BRAND",
 *   "component_sub_type": "BRAND_WECHAT_CHANNEL"
 * }
 *
 * 输出（失败）:
 * { "success": false, "error": { "message": "...", "code": 12345 } }
 */

import { callApi } from "tencentads-cli";

// ── 参数解析 ──────────────────────────────────────────────────────────────────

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

// ── 必填字段校验 ──────────────────────────────────────────────────────────────

if (input.account_id == null || input.account_id === "") {
  console.log(JSON.stringify({ success: false, error: { message: "missing required field: account_id" } }));
  process.exit(1);
}

if (!input.component_type) {
  console.log(JSON.stringify({ success: false, error: { message: "missing required field: component_type" } }));
  process.exit(1);
}

const accountId = String(input.account_id);
const componentType = String(input.component_type).toUpperCase();
const componentSubType = input.component_sub_type
  ? String(input.component_sub_type).toUpperCase()
  : undefined;

// ── 构造 component_value（含快捷模式） ────────────────────────────────────────

let componentValue = input.component_value;

// 快捷模式：视频号品牌形象
if (!componentValue && input.wechat_channels_username && componentType === 'BRAND') {
  const username = String(input.wechat_channels_username);

  // 品牌组件的 username 必须为 finder 格式（v2_xxx@finder）
  if (!username.startsWith('v2_') || !username.includes('@finder')) {
    console.log(JSON.stringify({
      success: false,
      error: {
        message: `wechat_channels_username 格式不正确: "${username}"。`
          + '品牌形象组件要求 finder 格式（v2_xxx@finder），'
          + 'export/xxx 格式的视频号标识无法用于创建品牌组件。',
      },
    }));
    process.exit(1);
  }

  componentValue = {
    brand: {
      value: {
        jump_info: {
          page_type: "PAGE_TYPE_WECHAT_CHANNELS_PROFILE",
          page_spec: {
            wechat_channels_profile_spec: {
              username,
            },
          },
        },
      },
    },
  };
}

// 快捷模式：行动按钮（ACTION_BUTTON）
if (!componentValue && input.button_text && componentType === 'MARKETING') {
  const subType = componentSubType || 'ACTION_BUTTON';
  componentValue = {
    [subType.toLowerCase()]: {
      value: {
        button_text: String(input.button_text),
        ...(input.button_page_type ? {
          jump_info: { page_type: String(input.button_page_type) }
        } : {}),
      },
    },
  };
}

// 快捷模式：文案（DESCRIPTION）
if (!componentValue && input.content && componentType === 'DESCRIPTION') {
  componentValue = {
    description: {
      value: { content: String(input.content) },
    },
  };
}

// 快捷模式：浮层卡片（FLOATING_ZONE）
if (!componentValue && input.floating_zone_type && componentType === 'MARKETING'
    && (!componentSubType || componentSubType.includes('FLOATING_ZONE'))) {
  componentValue = {
    floating_zone: {
      value: {
        floating_zone_type: String(input.floating_zone_type),
        ...(input.floating_zone_image_id ? { image_spec: { image_id: String(input.floating_zone_image_id) } } : {}),
        ...(input.title ? { title: String(input.title) } : {}),
        ...(input.desc ? { desc: String(input.desc) } : {}),
      },
    },
  };
}

// 快捷模式：卖点图（SHOP_IMAGE）
if (!componentValue && input.shop_image_id && componentType === 'MARKETING'
    && componentSubType === 'SHOP_IMAGE') {
  componentValue = {
    shop_image: {
      value: { image_id: String(input.shop_image_id) },
    },
  };
}

// 快捷模式：标签（LABEL）
if (!componentValue && input.label_content && componentType === 'MARKETING'
    && componentSubType === 'LABEL') {
  componentValue = {
    label: {
      value: { label_content: String(input.label_content) },
    },
  };
}

// 快捷模式：数据外显（SHOW_DATA）
if (!componentValue && input.conversion_data_type && componentType === 'MARKETING'
    && componentSubType === 'SHOW_DATA') {
  componentValue = {
    show_data: {
      value: { conversion_data_type: String(input.conversion_data_type) },
    },
  };
}

// 快捷模式：图集（IMAGE_LIST）
if (!componentValue && Array.isArray(input.image_ids) && componentType.startsWith('IMAGE_LIST')) {
  if (input.image_ids.length === 0) {
    console.log(JSON.stringify({
      success: false,
      error: { message: "image_ids 数组不能为空" },
    }));
    process.exit(1);
  }
  componentValue = {
    image_list: {
      value: {
        list: input.image_ids.map(id => ({ image_id: String(id) })),
      },
    },
  };
}

// 快捷模式：视频组件（VIDEO）
if (!componentValue && input.video_id && componentType === 'VIDEO') {
  componentValue = {
    video: {
      value: {
        video_id: String(input.video_id),
        ...(input.cover_id ? { cover_id: String(input.cover_id) } : {}),
      },
    },
  };
}

// 快捷模式：图片组件（IMAGE）
if (!componentValue && input.image_id && componentType === 'IMAGE') {
  componentValue = {
    image: {
      value: {
        image_id: String(input.image_id),
      },
    },
  };
}

// ── component_value 必填校验 ─────────────────────────────────────────────────

if (!componentValue) {
  console.log(JSON.stringify({
    success: false,
    error: {
      message: "missing required field: component_value (或使用快捷模式：VIDEO 传 video_id、IMAGE 传 image_id、IMAGE_LIST 传 image_ids、BRAND 传 wechat_channels_username、DESCRIPTION 传 content 等)",
    },
  }));
  process.exit(1);
}

// ── component_value 结构校验（拦截扁平格式错误） ───────────────────────────────
// VIDEO 和 IMAGE 都需要 {key}.value.{key_id} 嵌套结构
const FLAT_CHECK_MAP = {
  VIDEO: { key: 'video', idKey: 'video_id', extraShortcutParams: () => input.cover_id ? { cover_id: String(input.cover_id) } : {} },
  IMAGE: { key: 'image', idKey: 'image_id', extraShortcutParams: () => ({}) },
};

const flatConfig = FLAT_CHECK_MAP[componentType];
if (flatConfig && componentValue && typeof componentValue === 'object' && !Array.isArray(componentValue)) {
  const { key, idKey, extraShortcutParams } = flatConfig;

  // 检测扁平格式错误：{ video_id: "xxx" } 缺少 video.value 嵌套
  if (componentValue[idKey] && !componentValue[key]) {
    const suggested = {
      component_type: componentType,
      [idKey]: String(componentValue[idKey]),
      ...(componentSubType ? { component_sub_type: componentSubType } : {}),
      ...extraShortcutParams(componentValue),
    };
    console.log(JSON.stringify({
      success: false,
      error: {
        message:
          `${componentType} component_value 格式不正确：` +
          `正确需 ${key}.value.${idKey} 嵌套结构，但传了扁平的 ${idKey}。` +
          `请使用快捷模式：去掉 component_value，直接传 ${idKey}="${componentValue[idKey]}"。`,
        hint: 'use_shortcut',
        suggested_format: suggested,
      },
    }));
    process.exit(1);
  }

  // 自动纠正：正确嵌套但 id 为数字类型
  const nestedId = componentValue[key]?.value?.[idKey];
  if (nestedId && typeof nestedId === 'number') {
    componentValue[key].value[idKey] = String(nestedId);
  }
}

// ── 构建请求参数 ──────────────────────────────────────────────────────────────

const requestBody = {
  account_id: parseInt(accountId, 10),
  component_type: componentType,
  component_value: componentValue,
};

if (componentSubType) {
  requestBody.component_sub_type = componentSubType;
}

if (input.component_custom_name) {
  requestBody.component_custom_name = String(input.component_custom_name);
}

// ── 调用 API ─────────────────────────────────────────────────────────────────

try {
  const result = await callApi({
    method: "POST",
    path: "/v3.0/components/add",
    accountId,
    body: requestBody,
  });

  if (!result.success) {
    const errCode = result.error?.code ?? result.data?.code;
    const errMsg = result.error?.message ?? result.data?.message ?? '未知错误';
    console.log(JSON.stringify({
      success: false,
      error: {
        message: `创建组件失败: ${errMsg}`,
        code: errCode,
      },
    }));
    process.exit(1);
  }

  const data = result.data?.data ?? result.data ?? {};
  const componentId = data.component_id;

  console.log(JSON.stringify({
    success: true,
    component_id: componentId,
    component_type: componentType,
    component_sub_type: componentSubType ?? data.component_sub_type,
  }));
} catch (err) {
  console.log(JSON.stringify({
    success: false,
    error: { message: `API 调用异常: ${err.message}` },
  }));
  process.exit(1);
}
