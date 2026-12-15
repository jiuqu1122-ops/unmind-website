export type JsonObject = Record<string, unknown>;

export type AiModelModality = "chat" | "image" | "video" | "audio";
export type AiModelStatus = "DRAFT" | "PUBLISHED" | "RETIRED";
export type AiRoutingMode = "LEGACY" | "MANAGED";
export type AiPricingMode = "MANUAL" | "MARKUP";
export type VideoBillingType = "video_flat" | "video_second" | "video_duration" | "video_resolution_duration";
export type AiUsageModelKey = "IMAGE_ANALYSIS" | "CANVAS_TEXT" | "WEB_SEARCH";
export type ImageRouteExecutionMode = "INHERIT" | "DIRECT" | "TASK";
export type ImageTaskExecutionProfile = "USELG_IMAGE_TASK" | "GENERIC_TASK";
export type ImageReferenceConfig = {
  referenceSerializer?: "json_image" | "json_images" | "object_image_url" | "multipart_image_array";
  maxReferenceImages?: number;
  maxPromptCharacters?: number;
  referenceTransport?: "data_url" | "public_https";
  referenceRequestCount?: 1;
  referenceResponseFormat?: "url" | "b64_json";
};
export type ImageRequestParameters = Record<string, string | number | boolean>;
export const videoAdapterOptions = [
  ["", "兼容旧逻辑 / Legacy"],
  ["LEGACY_VIDEO", "Legacy Video"],
  ["MINIMAX_NATIVE_VIDEO", "MiniMax Native Video"],
  ["SEEDANCE_VIDEO", "Seedance Video"],
  ["VEO_VIDEO", "Veo Video"],
  ["KLING_VIDEO", "Kling Video"],
  ["GENERIC_ASYNC_VIDEO", "Generic Async Video"],
  ["MIKOTO_VIDEO", "Mikoto Video / 视频分组"],
  ["OPENAI_COMPATIBLE_VIDEO", "OpenAI Compatible Video"],
] as const;

export function videoAdapterConfigFor(adapterKey: string, current: JsonObject | null): JsonObject | null {
  if (adapterKey !== "GENERIC_ASYNC_VIDEO" && adapterKey !== "MIKOTO_VIDEO") return null;
  return {
    submitEndpoint: "/v1/videos",
    statusEndpointTemplate: "/v1/videos/{taskId}",
    contentEndpointTemplate: "/v1/videos/{taskId}/content",
    modelParameter: "model",
    promptParameter: "prompt",
    durationParameter: "seconds",
    resolutionParameter: "none",
    aspectRatioParameter: "none",
    referenceSerialization: "array",
    taskIdPath: "id",
    statusPath: "status",
    videoAvailablePath: "video_available",
    assetStatePath: "asset_state",
    pollAfterMsPath: "poll_after_ms",
    processingStatuses: ["queued", "in_progress", "pending_confirmation"],
    completedStatuses: ["completed"],
    failedStatuses: ["failed"],
    requiresVideoAvailable: true,
    idempotencyHeader: "Idempotency-Key",
    ...(adapterKey === "MIKOTO_VIDEO" ? {
      submitEndpoint: "/v1/videos/generations",
      taskIdPath: "task_id",
      statusPath: "data.status",
      contentUrlPath: "data.result.video_url",
      durationParameter: "duration",
      resolutionParameter: "resolution",
      aspectRatioParameter: "ratio",
      referenceImagesParameter: "images",
      referenceVideosParameter: "videos",
      referenceAudiosParameter: "audios",
      generateAudioParameter: "generate_audio",
      requiresVideoAvailable: false,
    } : {}),
    ...current,
  };
}

export type ImageAdapterConfig = JsonObject & ImageReferenceConfig & {
  requestParameters?: ImageRequestParameters;
  idempotencyHeader?: "Idempotency-Key";
  preserveTaskMetadata?: true;
  enableTaskOperations?: true;
};
export const imageTaskOperations = [
  "imagine", "blend", "describe", "shorten", "uploads", "upscale", "upscale_creative",
  "upscale_subtle", "upscale_subtile", "variation", "high_variation", "low_variation",
  "reroll", "zoom", "custom_zoom", "pan", "inpaint", "modal",
] as const;
export const imageTaskSpeeds = ["fast", "relax", "turbo"] as const;
export type ImageTaskOperation = typeof imageTaskOperations[number];
export type ImageTaskSpeed = typeof imageTaskSpeeds[number];
export type ImageOperationPrices = Partial<Record<ImageTaskOperation, Partial<Record<ImageTaskSpeed, string>>>>;
export type AiModelRoute = {
  id: string;
  canonicalModelId: string | null;
  provider: string;
  channelId: string | null;
  upstreamModelId: string;
  enabled: boolean;
  priority: number;
  healthStatus: string;
  upstreamAvailable: boolean;
  lastSyncedAt: string | null;
  costProfile: JsonObject | null;
  capabilitiesOverride: JsonObject | null;
  adapterKey: string | null;
  adapterConfig: ImageAdapterConfig | null;
  executionMode?: ImageRouteExecutionMode | null;
  executionConfig?: JsonObject | null;
  metadata: JsonObject | null;
  pricingSyncStatus: string;
  costUpdatedAt: string | null;
  updatedAt: string;
  channel: {
    id: string;
    name: string;
    kind: string;
    status: string;
  } | null;
  costHistory?: Array<{
    id: string;
    costProfile: JsonObject;
    pricingSyncStatus: string;
    observedAt: string;
  }>;
};

export type AdminAiModelSummary = {
  id: string;
  canonicalModelKey: string;
  displayName: string;
  modality: AiModelModality;
  enabled: boolean;
  visible: boolean;
  sortOrder: number;
  billingType: string;
  routingMode: AiRoutingMode;
  capabilities: JsonObject;
  status: AiModelStatus;
  updatedAt: string;
  defaultRouteId: string | null;
  currentRoute: AiModelRoute | null;
  routes: AiModelRoute[];
  currentPrice: JsonObject | null;
  pendingPrice: JsonObject | null;
  suggestedPrice: JsonObject | null;
  pricingMode: AiPricingMode;
  markupMultiplier: string;
  priceVersion: number | null;
  upstreamCosts: JsonObject[];
  lastSync: string | null;
};

export type AdminAiModelDetail = Omit<AdminAiModelSummary,
  "currentRoute" | "currentPrice" | "pendingPrice" | "suggestedPrice" | "pricingMode"
  | "markupMultiplier" | "priceVersion" | "upstreamCosts" | "lastSync"
> & {
  aliases: Array<{
    id: string;
    alias: string;
    source: string;
    confirmed: boolean;
  }>;
  pricing: {
    pricingMode: AiPricingMode;
    markupMultiplier: string;
    pendingPrice: JsonObject | null;
    suggestedPrice: JsonObject | null;
    currentVersion: {
      id: string;
      version: number;
      pricing: JsonObject;
      source: string;
      publishedAt: string;
    } | null;
  } | null;
  priceVersions: Array<{
    id: string;
    version: number;
    pricing: JsonObject;
    source: string;
    publishedAt: string;
  }>;
  _count?: {
    routes: number;
    priceVersions: number;
    requests: number;
    billingSettlements: number;
    usageBindings: number;
  };
};

export type AdminAiUsageModelBinding = {
  key: AiUsageModelKey;
  canonicalModelId: string | null;
  canonicalModelKey: string | null;
  displayName: string | null;
  fixedCredits: string | null;
  updatedAt: string | null;
  operational: boolean;
  route: AiModelRoute | null;
};

export type CapabilityOptionKind = "resolution" | "duration" | "aspectRatio";

export function normalizeCapabilityOption(value: string, kind: CapabilityOptionKind) {
  const normalized = value.trim().toLowerCase();
  if (kind === "duration") {
    const duration = Number(normalized);
    if (!Number.isSafeInteger(duration) || duration <= 0 || duration > 600) {
      throw new Error("时长必须是 1 到 600 秒的正整数");
    }
    return String(duration);
  }
  if (kind === "aspectRatio") {
    if (!/^\d{1,5}:\d{1,5}$/.test(normalized)) throw new Error("画面比例格式应为宽:高，例如 21:9");
    return normalized;
  }
  if (!/^[a-z0-9][a-z0-9._+-]{0,31}$/.test(normalized)) {
    throw new Error("分辨率只能包含字母、数字、点、下划线、加号或连字符");
  }
  return normalized;
}

export function normalizeCapabilityOptions(values: string[], kind: CapabilityOptionKind) {
  return Array.from(new Set(values.map(value => normalizeCapabilityOption(value, kind))));
}

type NumericRules = {
  integer?: boolean;
  min?: number;
  max?: number;
  rejectUnsupportedPrice?: boolean;
};

const validatedNumber = (value: unknown, label: string, rules: NumericRules = {}) => {
  if ((typeof value !== "number" && typeof value !== "string")
    || (typeof value === "string" && !value.trim())) {
    throw new Error(`${label}必须是数字`);
  }
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) throw new Error(`${label}不能是 NaN 或无限值`);
  if (rules.integer && !Number.isSafeInteger(numeric)) throw new Error(`${label}必须是整数`);
  if (rules.min !== undefined && numeric < rules.min) throw new Error(`${label}不能小于 ${rules.min}`);
  if (rules.max !== undefined && numeric > rules.max) throw new Error(`${label}不能大于 ${rules.max}`);
  if (rules.rejectUnsupportedPrice && numeric >= 99_999) {
    throw new Error("价格异常，请确认；不支持的规格请留空");
  }
  return numeric;
};

const numericObjectValues = (
  value: unknown,
  label: string,
  rules: NumericRules,
) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label}必须是对象`);
  }
  const visit = (item: unknown, path: string) => {
    if (item && typeof item === "object" && !Array.isArray(item)) {
      Object.entries(item as JsonObject).forEach(([key, child]) => visit(child, `${path}.${key}`));
      return;
    }
    validatedNumber(item, path, rules);
  };
  Object.entries(value as JsonObject).forEach(([key, item]) => visit(item, `${label}.${key}`));
};

const optionalPositiveDuration = (value: unknown, label: string) => (
  value === undefined
    ? undefined
    : validatedNumber(value, label, { integer: true, min: 1, max: 600 })
);

export const reasoningEfforts = ["none", "minimal", "low", "medium", "high", "xhigh", "max", "ultra"];

export const capacityFields = [
  { key: "contextWindowTokens", label: "模型上下文容量", min: 2 },
  { key: "maxOutputTokens", label: "最大输出 Token", min: 1 },
] as const;
export const maxCapacityTokens = 1_000_000_000;
type CapacityKey = typeof capacityFields[number]["key"];

export function capacityValue(current: JsonObject, key: CapacityKey) {
  const value = current[key];
  if (key === "maxOutputTokens") return String(value ?? "");
  // Wallet reads the smaller valid window when both keys exist on a legacy model.
  const windows = [value, current.maxContextTokens].filter((item): item is number =>
    typeof item === "number" && Number.isSafeInteger(item) && item > 0 && item <= maxCapacityTokens);
  return String(windows.length ? Math.min(...windows) : value ?? current.maxContextTokens ?? "");
}

export function capacityDraft(current: JsonObject, key: CapacityKey, input: string) {
  const next = { ...current };
  if (key === "contextWindowTokens") delete next.maxContextTokens;
  if (input === "") delete next[key];
  else next[key] = Number(input);
  return next;
}

// Editing unrelated channel capabilities must not freeze a copy of the model's current settings.
export function withoutChatOverrides(current: JsonObject, source: "model" | "discovery" = "model") {
  const next = { ...current };
  delete next.chatProtocol;
  delete next.supportedReasoningEfforts;
  delete next.defaultReasoningEffort;
  if (source === "model") {
    delete next.contextWindowTokens;
    delete next.maxContextTokens;
    delete next.maxOutputTokens;
  }
  return next;
}

export function reasoningDraft(current: JsonObject, selected: string[], preferred = current.defaultReasoningEffort) {
  const supported = reasoningEfforts.filter(option => selected.includes(option));
  const next: JsonObject = { ...current, supportedReasoningEfforts: supported };
  if (typeof preferred === "string" && supported.includes(preferred)) next.defaultReasoningEffort = preferred;
  else delete next.defaultReasoningEffort;
  return next;
}

export function validateCapabilitiesDraft(capabilities: JsonObject) {
  for (const { key, label, min } of capacityFields) {
    const value = capabilities[key];
    if (value === undefined) continue;
    if (typeof value !== "number") throw new Error(`${label}必须是数字`);
    validatedNumber(value, label, { integer: true, min, max: maxCapacityTokens });
  }
  if (capabilities.chatProtocol !== undefined && capabilities.chatProtocol !== "chat_completions" && capabilities.chatProtocol !== "responses") throw new Error("聊天接口协议无效");
  const efforts = capabilities.supportedReasoningEfforts;
  if (efforts !== undefined && (!Array.isArray(efforts) || efforts.length > reasoningEfforts.length
    || efforts.some(option => !reasoningEfforts.includes(option)))) throw new Error("推理强度列表包含无效档位");
  if (capabilities.defaultReasoningEffort !== undefined && (!Array.isArray(efforts)
    || !efforts.includes(capabilities.defaultReasoningEffort))) throw new Error("默认推理强度必须是已勾选的档位");
  if (capabilities.supportedQualities !== undefined && (!Array.isArray(capabilities.supportedQualities) || capabilities.supportedQualities.some(item => typeof item !== "string" || !/^[a-zA-Z0-9_-]{1,32}$/.test(item)))) throw new Error("质量档位无效");
  if (capabilities.qualityParameter !== undefined && (typeof capabilities.qualityParameter !== "string" || !/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(capabilities.qualityParameter) || ["model", "prompt", "n", "size", "images", "image", "__proto__", "constructor", "prototype"].includes(capabilities.qualityParameter))) throw new Error("质量参数名无效");
  if (capabilities.outputMode !== undefined && !["single_asset", "multiple_assets"].includes(String(capabilities.outputMode))) throw new Error("结果模式无效");
  if (capabilities.billingMode !== undefined && !["per_request", "per_image"].includes(String(capabilities.billingMode))) throw new Error("计费模式无效");
  if (capabilities.maxOutputImages !== undefined) validatedNumber(capabilities.maxOutputImages, "maxOutputImages", { integer: true, min: 1, max: 16 });
  const durationModeValue = capabilities.durationMode;
  const durationMode = durationModeValue === undefined ? undefined : String(durationModeValue);
  if (durationMode !== undefined && !["list", "range", "fixed"].includes(durationMode)) {
    throw new Error("durationMode 必须是 list、range 或 fixed");
  }
  const supportedDurationsValue = capabilities.supportedDurations;
  if (supportedDurationsValue !== undefined && !Array.isArray(supportedDurationsValue)) {
    throw new Error("supportedDurations 必须是数组");
  }
  const supportedDurations = Array.isArray(supportedDurationsValue)
    ? supportedDurationsValue.map((value, index) => validatedNumber(
      value,
      `supportedDurations[${index}]`,
      { integer: true, min: 1, max: 600 },
    ))
    : [];
  const defaultDuration = optionalPositiveDuration(
    capabilities.defaultDurationSeconds,
    "defaultDurationSeconds",
  );
  const rangeValue = capabilities.durationRange;
  let durationRange: { min: number; max: number; step: number } | undefined;
  if (rangeValue !== undefined) {
    if (!rangeValue || typeof rangeValue !== "object" || Array.isArray(rangeValue)) {
      throw new Error("durationRange 必须是对象");
    }
    const range = rangeValue as JsonObject;
    const min = validatedNumber(range.min, "durationRange.min", { integer: true, min: 1, max: 600 });
    const max = validatedNumber(range.max, "durationRange.max", { integer: true, min: 1, max: 600 });
    const step = validatedNumber(range.step, "durationRange.step", { integer: true, min: 1, max: 600 });
    if (min > max) throw new Error("durationRange.min 不能大于 durationRange.max");
    durationRange = { min, max, step };
  }
  if (durationMode === "list") {
    if (!supportedDurations.length) throw new Error("list 时长模式至少需要一个 supportedDurations");
    if (defaultDuration !== undefined && !supportedDurations.includes(defaultDuration)) {
      throw new Error("defaultDurationSeconds 必须属于 supportedDurations");
    }
  }
  if (durationMode === "range") {
    if (!durationRange) throw new Error("range 时长模式必须配置 durationRange");
    if (defaultDuration !== undefined
      && (defaultDuration < durationRange.min
        || defaultDuration > durationRange.max
        || (defaultDuration - durationRange.min) % durationRange.step !== 0)) {
      throw new Error("defaultDurationSeconds 必须落在 durationRange 的有效步长上");
    }
  }
  if (durationMode === "fixed") {
    const fixedDurations = new Set([
      ...supportedDurations,
      ...(defaultDuration === undefined ? [] : [defaultDuration]),
    ]);
    if (supportedDurations.length > 1 || fixedDurations.size !== 1) {
      throw new Error("fixed 时长模式必须且只能配置一个固定时长");
    }
  }

  const aspectRatioMode = capabilities.aspectRatioMode;
  if (aspectRatioMode !== undefined && !["list", "any", "unspecified"].includes(String(aspectRatioMode))) {
    throw new Error("aspectRatioMode 必须是 list、any 或 unspecified");
  }

  const referenceKinds = [
    ["Images", "supportsReferenceImage", "supportsReferenceImages", 32],
    ["Videos", "supportsReferenceVideo", "supportsVideoReference", 10],
    ["Audios", "supportsReferenceAudio", "supportsAudioReference", 10],
  ] as const;
  for (const [suffix, supportKey, supportAlias, limit] of referenceKinds) {
    const minKey = `minReference${suffix}`;
    const maxKey = `maxReference${suffix}`;
    const hasLimits = capabilities[minKey] !== undefined || capabilities[maxKey] !== undefined;
    const hasSupport = capabilities[supportKey] !== undefined || capabilities[supportAlias] !== undefined;
    if (!hasLimits && !hasSupport) continue;
    const min = capabilities[minKey] === undefined
      ? 0
      : validatedNumber(capabilities[minKey], minKey, { integer: true, min: 0, max: limit });
    const max = capabilities[maxKey] === undefined
      ? 0
      : validatedNumber(capabilities[maxKey], maxKey, { integer: true, min: 0, max: limit });
    if (min > max) throw new Error(`${minKey} 不能大于 ${maxKey}`);
    const supported = capabilities[supportKey] ?? capabilities[supportAlias];
    if (supported === false && (min !== 0 || max !== 0)) {
      throw new Error(`${supportKey} 关闭时参考数量必须为 0`);
    }
  }

  if (capabilities.maxOutputs !== undefined) {
    validatedNumber(capabilities.maxOutputs, "maxOutputs", { integer: true, min: 1, max: 16 });
  }
  if (capabilities.contextTiers !== undefined) {
    if (!Array.isArray(capabilities.contextTiers)) throw new Error("contextTiers 必须是数组");
    capabilities.contextTiers.forEach((tier, index) => {
      if (!tier || typeof tier !== "object" || Array.isArray(tier)) {
        throw new Error(`contextTiers[${index}] 必须是对象`);
      }
      const record = tier as JsonObject;
      for (const key of ["minInputTokens", "maxInputTokens", "maxOutputTokens"]) {
        if (record[key] !== undefined) {
          validatedNumber(record[key], `contextTiers[${index}].${key}`, { integer: true, min: 1 });
        }
      }
    });
  }
}

const pricingNumericKeys = new Set([
  "credits",
  "creditsPerRequest",
  "creditsPerImage",
  "creditsPerSecond",
  "creditsPerVideo",
  "creditsPerExtraReferenceImage",
  "creditsPerReferenceVideoSecond",
  "inputCreditsPerMillion",
  "outputCreditsPerMillion",
  "cachedInputCreditsPerMillion",
  "cacheWriteCreditsPerMillion",
]);
const pricingIntegerKeys = new Set(["includedReferenceImages"]);
const pricingMapKeys = new Set([
  "creditsPerImageByResolution",
  "creditsByDuration",
  "creditsByResolution",
  "creditsByCount",
  "creditsByInputMode",
  "referenceVideoCreditsByResolution",
]);

const imageOperationCreditPattern = /^(?:0|[1-9]\d{0,15})(?:\.\d{1,6})?$/;
const isPlainObject = (value: unknown): value is JsonObject => Boolean(value)
  && typeof value === "object" && !Array.isArray(value)
  && [Object.prototype, null].includes(Object.getPrototypeOf(value));

export function validateImageOperationPrices(value: unknown): asserts value is ImageOperationPrices {
  if (!isPlainObject(value)) throw new Error("操作定价必须是按操作和速度配置的对象");
  for (const [operation, prices] of Object.entries(value)) {
    if (!(imageTaskOperations as readonly string[]).includes(operation) || !isPlainObject(prices)) {
      throw new Error("操作定价包含未知操作或无效价格表");
    }
    for (const [speed, price] of Object.entries(prices)) {
      if (!(imageTaskSpeeds as readonly string[]).includes(speed)
        || typeof price !== "string" || !imageOperationCreditPattern.test(price)) {
        throw new Error("操作价格必须使用已知速度，填写非负十进制字符串（最多 16 位整数和 6 位小数）");
      }
    }
  }
}

export function imageOperationPriceDraftFor(
  pricing: JsonObject, operation: ImageTaskOperation, speed: ImageTaskSpeed, text: string,
): JsonObject {
  const matrix = isPlainObject(pricing.creditsPerOperation) ? { ...pricing.creditsPerOperation } : {};
  const row = isPlainObject(matrix[operation]) ? { ...matrix[operation] } : {};
  if (!text.trim()) delete row[speed];
  else row[speed] = text;
  if (Object.keys(row).length) matrix[operation] = row;
  else delete matrix[operation];
  const next = { ...pricing };
  if (Object.keys(matrix).length) next.creditsPerOperation = matrix;
  else delete next.creditsPerOperation;
  return next;
}

export function validatePricingDraft(pricing: JsonObject) {
  if (pricing.creditsPerOperation !== undefined) {
    if (pricing.billingType !== "image_flat") throw new Error("操作定价仅支持 image_flat 图片计费");
    validateImageOperationPrices(pricing.creditsPerOperation);
  }
  const visit = (value: unknown) => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!value || typeof value !== "object") return;
    Object.entries(value as JsonObject).forEach(([key, item]) => {
      if (pricingMapKeys.has(key)) {
        numericObjectValues(item, key, { min: 0, rejectUnsupportedPrice: true });
      } else if (pricingNumericKeys.has(key)) {
        validatedNumber(item, key, { min: 0, rejectUnsupportedPrice: true });
      } else if (pricingIntegerKeys.has(key)) {
        validatedNumber(item, key, { integer: true, min: 0 });
      } else {
        visit(item);
      }
    });
  };
  if (pricing.creditsPerImageByResolutionQuality !== undefined) numericObjectValues(pricing.creditsPerImageByResolutionQuality, "creditsPerImageByResolutionQuality", { min: 0, rejectUnsupportedPrice: true });
  visit(pricing);
}

const costNumericKeys = new Set([
  "cnyPerSecond",
  "cnyPerRequest",
  "cnyPerImage",
  "amountPerSecond",
  "amountPerVideo",
  "upstreamInputCnyPer1m",
  "upstreamOutputCnyPer1m",
  "upstreamCacheReadCnyPer1m",
  "upstreamCacheWriteCnyPer1m",
]);
const costMapKeys = new Set(["cnyPerImageByResolution", "amountPerImageByResolution"]);

export function validateCostProfileDraft(costProfile: JsonObject) {
  if (costProfile.currency !== undefined && costProfile.currency !== "USD" && costProfile.currency !== "CNY") {
    throw new Error("currency 必须是 USD 或 CNY");
  }
  const isCostNumericKey = (key: string) => costNumericKeys.has(key)
    || /^cnyPer[A-Z0-9_]/.test(key)
    || /^amountPer[A-Z0-9_]/.test(key)
    || (/^upstream[A-Z0-9_]/.test(key) && /Cny(?:Per|$)/.test(key));
  const visit = (value: unknown) => {
    if (Array.isArray(value)) return value.forEach(visit);
    if (!value || typeof value !== "object") return;
    Object.entries(value as JsonObject).forEach(([key, item]) => {
      if (costMapKeys.has(key)) numericObjectValues(item, key, { min: 0 });
      else if (isCostNumericKey(key)) validatedNumber(item, key, { min: 0 });
      else visit(item);
    });
  };
  for (const key of ["cnyPerImageByResolutionQuality", "amountPerImageByResolutionQuality"]) if (costProfile[key] !== undefined) numericObjectValues(costProfile[key], key, { min: 0 });
  visit(costProfile);
  if (costProfile.billingType !== undefined) {
    if (costProfile.billingType !== "video_flat" && costProfile.billingType !== "video_second") {
      throw new Error("视频成本计费方式必须是 video_flat 或 video_second");
    }
    const amount = costProfile.billingType === "video_flat"
      ? costProfile.amountPerVideo
      : costProfile.amountPerSecond;
    if (amount === undefined || amount === "") {
      throw new Error(costProfile.billingType === "video_flat" ? "请填写每条视频成本" : "请填写每秒视频成本");
    }
  }
}

const protectedImageRequestParameters = new Set([
  "model", "prompt", "image", "images", "input", "input_images", "mask", "mask_base64",
  "size", "resolution", "aspect_ratio", "quality", "background", "output_format", "output_compression",
  "stream", "async", "prototype", ...Object.getOwnPropertyNames(Object.prototype),
].map(key => key.toLowerCase()));

export function validateImageRequestParameters(value: unknown): asserts value is ImageRequestParameters {
  if (!value || typeof value !== "object" || Array.isArray(value)
    || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    throw new Error("固定请求参数必须是 JSON 对象");
  }
  const entries = Object.entries(value);
  if (entries.length > 20) throw new Error("固定请求参数最多允许 20 个字段");
  for (const [key, parameter] of entries) {
    if (!/^[A-Za-z_][A-Za-z0-9_]{0,63}$/.test(key) || protectedImageRequestParameters.has(key.toLowerCase())) {
      throw new Error("固定请求参数含无效或受保护的字段名");
    }
    if (!(typeof parameter === "string" && parameter.length <= 1000)
      && !(typeof parameter === "number" && Number.isFinite(parameter))
      && typeof parameter !== "boolean") {
      throw new Error(`固定请求参数 ${key} 必须是最多 1000 字符的字符串、有限数字或布尔值`);
    }
    if (key === "n" && (typeof parameter !== "number" || !Number.isInteger(parameter) || parameter < 1 || parameter > 10)) {
      throw new Error("固定请求参数 n 必须是 1 到 10 的整数");
    }
    if (key === "response_format" && parameter !== "url" && parameter !== "b64_json") {
      throw new Error("固定请求参数 response_format 必须是 url 或 b64_json");
    }
  }
}

export function parseImageRequestParametersDraft(text: string): ImageRequestParameters | undefined {
  if (!text.trim()) return undefined;
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new Error("固定请求参数 JSON 格式无效"); }
  validateImageRequestParameters(parsed);
  return Object.keys(parsed).length ? parsed : undefined;
}

export function imageAdapterConfigWithRequestParametersDraft(
  adapterKey: string,
  current: JsonObject | null,
  text?: string,
): JsonObject | null {
  if (adapterKey !== "GENERIC_OPENAI_IMAGE" || text === undefined) return current;
  const requestParameters = parseImageRequestParametersDraft(text);
  if (current === null && requestParameters === undefined) return null;
  const config = { ...current };
  if (requestParameters === undefined) delete config.requestParameters;
  else config.requestParameters = requestParameters;
  validateAdapterConfigDraft(config, adapterKey);
  return config;
}

export function validateAdapterConfigDraft(adapterConfig: JsonObject, adapterKey?: string) {
  if (adapterKey === "GENERIC_OPENAI_IMAGE" && adapterConfig.idempotencyHeader !== undefined
    && adapterConfig.idempotencyHeader !== "Idempotency-Key") {
    throw new Error("Generic 图片幂等请求头只能设置为 Idempotency-Key，或保持未设置");
  }
  if (adapterKey === "GENERIC_OPENAI_IMAGE" && adapterConfig.preserveTaskMetadata !== undefined
    && adapterConfig.preserveTaskMetadata !== true) {
    throw new Error("Generic 图片任务信息保留只能设置为 true，或保持未设置");
  }
  if (adapterKey === "GENERIC_OPENAI_IMAGE" && adapterConfig.enableTaskOperations !== undefined) {
    if (adapterConfig.enableTaskOperations !== true) throw new Error("任务后续操作接口只能设置为 true，或保持未设置");
    const parameters = adapterConfig.requestParameters as JsonObject | undefined;
    if (adapterConfig.preserveTaskMetadata !== true || adapterConfig.idempotencyHeader !== "Idempotency-Key"
      || parameters?.operation !== "imagine" || parameters.n !== 1
      || !(imageTaskSpeeds as readonly unknown[]).includes(parameters.speed)) {
      throw new Error("开放任务后续操作需保留任务信息、启用 Idempotency-Key，并配置固定 operation=imagine、有效 speed 和 n=1");
    }
  }
  const enumFields: Record<string, readonly string[]> = {
    durationParameter: ["none", "seconds", "duration"],
    resolutionParameter: ["none", "size", "resolution"],
    aspectRatioParameter: ["none", "aspect_ratio", "ratio"],
    referenceSerialization: ["array"],
    referenceSerializer: ["json_image", "json_images", "object_image_url", "multipart_image_array"],
    referenceTransport: ["public_https", "data_url"],
    referenceResponseFormat: ["url", "b64_json"],
  };
  Object.entries(enumFields).forEach(([key, allowed]) => {
    const value = adapterConfig[key];
    if (value !== undefined && (typeof value !== "string" || !allowed.includes(value))) {
      throw new Error(`${key} 配置无效`);
    }
  });
  for (const [key, maximum] of [["maxReferenceImages", 10], ["maxPromptCharacters", 32000]] as const) {
    const value = adapterConfig[key];
    if (value !== undefined && (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > maximum)) {
      throw new Error(`${key} must be an integer between 1 and ${maximum}`);
    }
  }
  if (adapterConfig.maxReferenceImages === 10 && adapterConfig.referenceSerializer !== "multipart_image_array") {
    throw new Error("10 references require explicit multipart image[] file upload");
  }
  if (adapterConfig.referenceRequestCount !== undefined && adapterConfig.referenceRequestCount !== 1) {
    throw new Error("referenceRequestCount 只能设置为数字 1，或保持未设置");
  }
  if ((adapterKey === undefined || adapterKey === "GENERIC_OPENAI_IMAGE") && adapterConfig.requestParameters !== undefined) {
    validateImageRequestParameters(adapterConfig.requestParameters);
    if (adapterConfig.referenceRequestCount !== undefined && adapterConfig.requestParameters.n !== undefined
      && adapterConfig.referenceRequestCount !== adapterConfig.requestParameters.n) {
      throw new Error("固定请求参数 n 与参考图请求数量冲突");
    }
    if (adapterConfig.referenceResponseFormat !== undefined && adapterConfig.requestParameters.response_format !== undefined
      && adapterConfig.referenceResponseFormat !== adapterConfig.requestParameters.response_format) {
      throw new Error("固定请求参数 response_format 与参考图返回格式冲突");
    }
  }
  const stringFields = [
    "modelParameter",
    "promptParameter",
    "referenceImagesParameter",
    "referenceVideosParameter",
    "referenceAudiosParameter",
    "generateAudioParameter",
    "contentUrlPath",
    "taskIdPath",
    "statusPath",
    "videoAvailablePath",
    "assetStatePath",
    "pollAfterMsPath",
    "submitEndpoint",
    "statusEndpointTemplate",
    "contentEndpointTemplate",
    "generationEndpoint",
    "editEndpoint",
    "statusEndpoint",
  ];
  stringFields.forEach((key) => {
    if (adapterConfig[key] !== undefined && typeof adapterConfig[key] !== "string") {
      throw new Error(`${key} 必须是字符串`);
    }
  });
  for (const key of ["requiresVideoAvailable", "defaultGenerateAudio"]) {
    if (adapterConfig[key] !== undefined && typeof adapterConfig[key] !== "boolean") {
      throw new Error(`${key} 必须是布尔值`);
    }
  }
  if (adapterKey === "GENERIC_ASYNC_VIDEO" || adapterKey === "MIKOTO_VIDEO") {
    if (adapterConfig.contentUrlPath !== undefined
      && !(typeof adapterConfig.contentUrlPath === "string" && adapterConfig.contentUrlPath.trim())) {
      throw new Error("请填写查询结果中的视频 URL 路径");
    }
    if (adapterConfig.defaultGenerateAudio !== undefined
      && !(typeof adapterConfig.generateAudioParameter === "string" && adapterConfig.generateAudioParameter.trim())) {
      throw new Error("设置声音默认值前，请先填写生成音频参数");
    }
    for (const key of ["submitEndpoint", "statusEndpointTemplate", "contentEndpointTemplate"]) {
      const endpoint = adapterConfig[key];
      if (typeof endpoint === "string" && endpoint && !/^\/(?!\/)/.test(endpoint)) {
        throw new Error(`${key} 必须是以 / 开头的相对接口地址`);
      }
    }
    for (const key of ["statusEndpointTemplate", ...(!adapterConfig.contentUrlPath ? ["contentEndpointTemplate"] : [])]) {
      const endpoint = adapterConfig[key];
      if (typeof endpoint === "string" && endpoint && !endpoint.includes("{taskId}")) {
        throw new Error(`${key} 必须包含 {taskId}`);
      }
    }
    if (["referenceImagesParameter", "referenceVideosParameter", "referenceAudiosParameter"].some(key => adapterConfig[key])
      && adapterConfig.referenceSerialization !== "array") {
      throw new Error("视频参考素材必须按 array 数组发送");
    }
  }
  if (adapterConfig.async !== undefined
    && adapterConfig.async !== true
    && adapterConfig.async !== false
    && adapterConfig.async !== "inherit") {
    throw new Error("async 配置无效");
  }
}

export function validateImageTaskOperationsDraft(
  adapterKey: string, executionMode: unknown, adapterConfig: JsonObject | null, executionConfig: JsonObject | null,
) {
  if (adapterKey !== "GENERIC_OPENAI_IMAGE" || adapterConfig?.enableTaskOperations !== true) return;
  if (imageRouteExecutionMode(executionMode) !== "TASK" || executionConfig?.profile !== "GENERIC_TASK") {
    throw new Error("任务后续操作接口仅支持 Generic OpenAI Images + 异步任务 + Generic Task");
  }
  validateAdapterConfigDraft(adapterConfig, adapterKey);
}

export function imageRouteExecutionMode(value: unknown): ImageRouteExecutionMode {
  return value === "DIRECT" || value === "TASK" ? value : "INHERIT";
}

export function imageTaskExecutionConfigFor(
  profile: ImageTaskExecutionProfile | "",
  current: JsonObject | null | undefined = null,
  adapterAsync?: boolean,
  modelIdentities: readonly string[] = [],
): JsonObject {
  const shared = {
    taskIdPath: "task_id",
    statusPath: "status",
    pollAfterMsPath: "poll_after_ms",
    processingStatuses: ["queued", "pending", "processing", "in_progress"],
    completedStatuses: ["success", "succeeded", "completed", "done", "finished"],
    failedStatuses: ["failed", "failure", "error", "cancelled", "canceled"],
    assetArrayPath: "assets",
    signedUrlPath: "signed_url",
    downloadUrlPath: "download_url",
    urlPath: "url",
    submitTimeoutMs: 60000,
  };
  if (profile === "USELG_IMAGE_TASK") {
    const config: JsonObject = {
      ...shared,
      profile,
      submitEndpoint: "",
      statusEndpointTemplate: "/v1/images/tasks/{taskId}?view=summary",
      ...current,
    };
    const endpoint = typeof config.submitEndpoint === "string" ? config.submitEndpoint.trim() : "";
    if (config.asyncParameterName == null
      && modelIdentities.some(identity => /^(?:gptimage25|image25)/.test(identity.toLowerCase().replace(/[^a-z0-9]/g, "")))
      && (endpoint === "/v1/images/generations" || endpoint === "/v1/images/edits")) {
      return { ...config, asyncParameterName: "async", asyncParameterValue: config.asyncParameterValue ?? adapterAsync ?? true };
    }
    return config;
  }
  if (profile === "GENERIC_TASK") return {
    ...shared,
    profile,
    submitEndpoint: "",
    statusEndpointTemplate: "",
    resultEndpointTemplate: "",
    ...current,
  };
  return { ...current };
}

export function validateImageRouteExecutionDraft(
  executionModeValue: unknown,
  executionConfig: JsonObject | null | undefined,
) {
  const executionMode = imageRouteExecutionMode(executionModeValue);
  if (executionMode !== "TASK") {
    if (executionConfig !== null && executionConfig !== undefined) {
      throw new Error("非异步任务模式不能保留 executionConfig");
    }
    return;
  }
  const config = executionConfig ?? {};
  if (config.profile !== "USELG_IMAGE_TASK" && config.profile !== "GENERIC_TASK") {
    throw new Error("异步任务模式必须选择任务协议");
  }
  if (typeof config.submitEndpoint !== "string"
    || !/^\/(?!\/)/.test(config.submitEndpoint.trim())) {
    throw new Error("异步任务模式必须填写有效的 Submit Endpoint");
  }
  if (/:generateContent(?:\?|$)/i.test(config.submitEndpoint.trim())) {
    throw new Error("Gemini generateContent 不是已确认的快速任务提交接口，不能用于异步任务模式");
  }
  const statusEndpoint = typeof config.statusEndpointTemplate === "string"
    ? config.statusEndpointTemplate.trim()
    : "";
  const resultEndpoint = typeof config.resultEndpointTemplate === "string"
    ? config.resultEndpointTemplate.trim()
    : "";
  if (!statusEndpoint && !resultEndpoint) {
    throw new Error("异步任务模式必须填写状态接口或结果接口模板");
  }
  for (const [key, value] of Object.entries(config)) {
    if (key.endsWith("Path") && (typeof value !== "string" || !value.trim())) {
      throw new Error(`${key} 必须是非空字符串`);
    }
  }
  if (config.submitTimeoutMs !== undefined) {
    const timeout = Number(config.submitTimeoutMs);
    if (!Number.isInteger(timeout) || timeout < 45000 || timeout > 90000) {
      throw new Error("submitTimeoutMs 必须是 45000 到 90000 之间的整数");
    }
  }
  if (config.asyncParameterValue !== undefined
    && (typeof config.asyncParameterName !== "string" || !config.asyncParameterName.trim())) {
    throw new Error("配置 async 参数值前必须填写参数名");
  }
}

export type AdminAiUsageModelBindings = {
  items: AdminAiUsageModelBinding[];
  candidates: Record<AiUsageModelKey, Array<{
    id: string;
    canonicalModelKey: string;
    displayName: string;
    billingType?: string;
  }>>;
  imageAnalysisExcluded?: Array<{
    id: string;
    canonicalModelKey: string;
    displayName: string;
    reason: "DISABLED_MODEL" | "UNPUBLISHED_MODEL" | "NO_ACTIVE_ROUTE" | "NO_VISION_CAPABILITY";
  }>;
};

export const imageSizes = ["1K", "2K", "4K", "8K"] as const;
export const imageResolutionKeys = imageSizes.map(size => size.toLowerCase());

export type LayerTaskMode = "split" | "edit";
export type LayerTaskRouteConfig = {
  enabled: boolean;
  endpoint: string;
  adapter: string;
  imageSize?: typeof imageSizes[number];
  creditsPerRequest?: string;
  creditsPerOutputImage?: string;
  maxMegapixels: number;
  maxLayers: number;
};
export type AdminLayerTasks = {
  items: Record<LayerTaskMode, {
    modelKey: string | null;
    modelName: string | null;
    currentRoute: { id: string; channelName: string; upstreamModelId: string; creditsPerRequest: string; creditsPerOutputImage?: string } | null;
  }>;
  models: Array<{
    canonicalModelKey: string;
    displayName: string;
    defaultRouteId: string | null;
    routes: Array<{
      id: string;
      upstreamModelId: string;
      enabled: boolean;
      upstreamAvailable: boolean;
      channel: { name: string; kind: string; status: string };
      configs: Record<LayerTaskMode, LayerTaskRouteConfig | null>;
    }>;
  }>;
};

export type AiUpstreamDiscovery = {
  id: string;
  provider: string;
  channelId: string;
  upstreamModelId: string;
  suggestedModality: AiModelModality | null;
  modalityOverride: AiModelModality | null;
  effectiveModality: AiModelModality | null;
  availability: string;
  capabilities: JsonObject | null;
  context: unknown;
  resolution: unknown;
  duration: unknown;
  discoveredCost: JsonObject | null;
  metadata: JsonObject | null;
  status: string;
  lastSyncedAt: string;
  updatedAt: string;
  channel: {
    id: string;
    name: string;
    kind: string;
    status: string;
  };
};

export function effectiveDiscoveryModality(discovery: Pick<
  AiUpstreamDiscovery,
  "effectiveModality" | "modalityOverride" | "suggestedModality"
>) {
  return discovery.effectiveModality
    ?? discovery.modalityOverride
    ?? discovery.suggestedModality;
}

export const modalityLabel: Record<AiModelModality, string> = {
  chat: "Chat",
  audio: "音乐",
  image: "图片",
  video: "视频",
};

export const billingTypesByModality: Record<AiModelModality, string[]> = {
  audio: ["music_flat"],
  chat: ["token", "request"],
  image: ["image_resolution", "image_flat", "image_count"],
  video: ["video_second", "video_flat", "video_duration", "video_resolution_duration"],
};

export const videoBillingTypeOptions: Array<{ value: VideoBillingType; label: string }> = [
  { value: "video_flat", label: "按条计费" },
  { value: "video_second", label: "按秒计费" },
  { value: "video_duration", label: "按时长档位" },
  { value: "video_resolution_duration", label: "按分辨率 × 秒" },
];

const videoBasePriceKeys = new Set([
  "credits",
  "creditsPerSecond",
  "creditsPerVideo",
  "creditsByDuration",
  "creditsByResolution",
  "creditsByCount",
  "creditsByInputMode",
]);

export function videoPricingDraftForBillingType(value: JsonObject, billingType: VideoBillingType) {
  const next = Object.fromEntries(Object.entries(value).filter(([key]) => !videoBasePriceKeys.has(key))) as JsonObject;
  next.billingType = billingType;
  if (billingType === "video_flat" && value.creditsPerVideo !== undefined) {
    next.creditsPerVideo = value.creditsPerVideo;
  } else if (billingType === "video_second") {
    const creditsPerSecond = value.creditsPerSecond
      ?? (value.billingType === "video_second" ? value.credits : undefined);
    if (creditsPerSecond !== undefined) next.creditsPerSecond = creditsPerSecond;
  } else if (billingType === "video_duration") {
    if (value.creditsByDuration !== undefined) next.creditsByDuration = value.creditsByDuration;
    if (value.creditsPerSecond !== undefined) next.creditsPerSecond = value.creditsPerSecond;
  } else if (billingType === "video_resolution_duration" && value.creditsByResolution !== undefined) {
    next.creditsByResolution = value.creditsByResolution;
  }
  return next;
}

export function resolveVideoCostBillingType(value: JsonObject): "video_flat" | "video_second" {
  if (value.billingType === "video_flat" || value.billingType === "video_second") return value.billingType;
  if (value.amountPerVideo !== undefined || value.cnyPerRequest !== undefined) return "video_flat";
  return "video_second";
}

export function videoCostDraftForBillingType(value: JsonObject, billingType: "video_flat" | "video_second") {
  const next = Object.fromEntries(Object.entries(value).filter(([key]) => ![
    "billingType",
    "amountPerVideo",
    "amountPerSecond",
    "cnyPerRequest",
    "cnyPerSecond",
  ].includes(key))) as JsonObject;
  next.currency = value.currency === "USD" ? "USD" : "CNY";
  next.billingType = billingType;
  if (billingType === "video_flat") {
    const amount = value.amountPerVideo ?? value.cnyPerRequest;
    if (amount !== undefined) next.amountPerVideo = amount;
  } else {
    const amount = value.amountPerSecond ?? value.cnyPerSecond;
    if (amount !== undefined) next.amountPerSecond = amount;
  }
  return next;
}

const isObject = (value: unknown): value is JsonObject => (
  Boolean(value) && typeof value === "object" && !Array.isArray(value)
);

const numberValue = (value: unknown) => {
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
};

const objectValue = (value: unknown) => isObject(value) ? value : null;

const firstNumber = (value: JsonObject | null, keys: string[]) => {
  for (const key of keys) {
    const numeric = numberValue(value?.[key]);
    if (numeric !== null) return numeric;
  }
  return null;
};

const compactNumber = (value: number) => new Intl.NumberFormat("zh-CN", {
  maximumFractionDigits: 6,
}).format(value);

const resolutionEntries = (value: unknown) => {
  const object = objectValue(value);
  if (!object) return [] as Array<[string, number]>;
  const preferred = [...imageResolutionKeys, "480p", "720p", "768p", "1080p", ...imageSizes];
  const entries = Object.entries(object).flatMap(([key, item]) => {
    const numeric = numberValue(item);
    return numeric === null ? [] : [[key, numeric] as [string, number]];
  });
  return entries.sort(([left], [right]) => {
    const leftIndex = preferred.indexOf(left);
    const rightIndex = preferred.indexOf(right);
    return (leftIndex < 0 ? preferred.length : leftIndex) - (rightIndex < 0 ? preferred.length : rightIndex);
  });
};

export const unsupportedPriceSentinel = 99_999;

export const isUnsupportedPrice = (value: unknown) => {
  const numeric = numberValue(value);
  return numeric !== null && numeric >= unsupportedPriceSentinel;
};

export function formatJson(value: unknown) {
  return JSON.stringify(value ?? {}, null, 2);
}

export function parseJsonObject(text: string, label: string, allowEmpty = false): JsonObject | null {
  if (!text.trim() && allowEmpty) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text.trim() || "{}");
  } catch {
    throw new Error(`${label}必须是有效的 JSON`);
  }
  if (!isObject(parsed)) throw new Error(`${label}必须是 JSON 对象`);
  return parsed;
}

export function canonicalKeyDraft(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120);
}

export function priceSummary(pricing: JsonObject | null) {
  if (!pricing) return "未发布";
  const billingType = String(pricing.billingType || "");
  if (billingType === "image_flat" && isPlainObject(pricing.creditsPerOperation)) {
    const entries = Object.entries(pricing.creditsPerOperation).flatMap(([operation, speeds]) => (
      (imageTaskOperations as readonly string[]).includes(operation) && isPlainObject(speeds)
        ? Object.entries(speeds).filter(([speed, price]) => (imageTaskSpeeds as readonly string[]).includes(speed)
          && typeof price === "string" && imageOperationCreditPattern.test(price))
        : []
    ));
    if (entries.length) return `按操作定价 · ${entries.length} 项`;
  }
  const resolutions = resolutionEntries(pricing.creditsPerImageByResolution);
  if (resolutions.length) {
    return resolutions.map(([key, value]) => (
      isUnsupportedPrice(value)
        ? `${key.toUpperCase()} 不支持`
        : `${key.toUpperCase()} ${compactNumber(value)} 点`
    )).join(" · ");
  }
  if (billingType === "token") {
    const standard = objectValue(pricing.standard);
    const input = firstNumber(standard, ["inputCreditsPerMillion"]);
    const output = firstNumber(standard, ["outputCreditsPerMillion"]);
    if (input !== null && output !== null) return `输入 ${compactNumber(input)} / 输出 ${compactNumber(output)} 点·1M`;
  }
  if (billingType === "video_flat") {
    const perVideo = firstNumber(pricing, ["creditsPerVideo"]);
    return perVideo === null ? "按条价格未配置" : `${compactNumber(perVideo)} 点/条`;
  }
  if (billingType === "video_second") {
    const perSecond = firstNumber(pricing, ["creditsPerSecond", "credits"]);
    return perSecond === null ? "按秒价格未配置" : `${compactNumber(perSecond)} 点/秒`;
  }
  if (billingType === "video_duration") {
    const durations = resolutionEntries(pricing.creditsByDuration);
    if (durations.length) return durations.map(([key, value]) => `${key}秒 ${compactNumber(value)} 点/条`).join(" · ");
    const fallback = firstNumber(pricing, ["creditsPerSecond"]);
    return fallback === null ? "时长价格未配置" : `备用 ${compactNumber(fallback)} 点/秒`;
  }
  if (billingType === "video_resolution_duration") {
    const videoResolutions = resolutionEntries(pricing.creditsByResolution);
    return videoResolutions.length
      ? videoResolutions.map(([key, value]) => `${key.toUpperCase()} ${compactNumber(value)} 点/秒`).join(" · ")
      : "分辨率价格未配置";
  }
  const perRequest = firstNumber(pricing, ["creditsPerRequest"]);
  if (perRequest !== null) return isUnsupportedPrice(perRequest) ? "不支持" : `${compactNumber(perRequest)} 点/次`;
  const perImage = firstNumber(pricing, ["creditsPerImage"]);
  if (perImage !== null) return isUnsupportedPrice(perImage) ? "不支持" : `${compactNumber(perImage)} 点/张`;
  const perSecond = firstNumber(pricing, ["creditsPerSecond", "credits"]);
  if (perSecond !== null) return isUnsupportedPrice(perSecond) ? "不支持" : `${compactNumber(perSecond)} 点/秒`;
  return billingType || "已配置";
}

export function costSummary(cost: JsonObject | null) {
  if (!cost) return "成本未同步";
  const currency = cost.currency === "USD" ? "USD" : "CNY";
  const symbol = currency === "USD" ? "$" : "¥";
  const videoBillingType = cost.billingType === "video_flat" || cost.billingType === "video_second"
    ? cost.billingType
    : null;
  if (videoBillingType === "video_flat") {
    const perVideo = firstNumber(cost, ["amountPerVideo", "cnyPerRequest"]);
    return perVideo === null ? "按条成本未配置" : `${symbol}${compactNumber(perVideo)}/条`;
  }
  if (videoBillingType === "video_second") {
    const perSecond = firstNumber(cost, ["amountPerSecond", "cnyPerSecond"]);
    return perSecond === null ? "按秒成本未配置" : `${symbol}${compactNumber(perSecond)}/秒`;
  }
  const resolutions = resolutionEntries(currency === "USD" ? cost.amountPerImageByResolution : cost.cnyPerImageByResolution);
  if (resolutions.length) {
    return resolutions.map(([key, value]) => `${key.toUpperCase()} ${currency === "USD" ? "$" : "¥"}${compactNumber(value)}`).join(" · ");
  }
  const standard = objectValue(cost.standard);
  const input = firstNumber(standard, ["upstreamInputCnyPer1m"]);
  const output = firstNumber(standard, ["upstreamOutputCnyPer1m"]);
  if (input !== null && output !== null) return `输入 ¥${compactNumber(input)} / 输出 ¥${compactNumber(output)}·1M`;
  const perSecond = firstNumber(cost, ["cnyPerSecond"]);
  if (perSecond !== null) return `¥${compactNumber(perSecond)}/秒`;
  const perRequest = firstNumber(cost, ["cnyPerRequest", "cnyPerImage"]);
  if (perRequest !== null) return `¥${compactNumber(perRequest)}/次`;
  return "成本已记录";
}

function representativePair(pricing: JsonObject | null, cost: JsonObject | null) {
  if (!pricing || !cost) return null;
  if (cost.currency === "USD") return null;
  const billingType = String(pricing.billingType || "");
  if (billingType === "video_flat") {
    const sellPoints = firstNumber(pricing, ["creditsPerVideo"]);
    const costCny = firstNumber(cost, ["amountPerVideo", "cnyPerRequest"]);
    const costMode = resolveVideoCostBillingType(cost);
    return costMode === "video_flat" && sellPoints !== null && costCny !== null ? { sellPoints, costCny } : null;
  }
  if (billingType === "video_second") {
    const sellPoints = firstNumber(pricing, ["creditsPerSecond", "credits"]);
    const costCny = firstNumber(cost, ["amountPerSecond", "cnyPerSecond"]);
    const costMode = resolveVideoCostBillingType(cost);
    return costMode === "video_second" && sellPoints !== null && costCny !== null ? { sellPoints, costCny } : null;
  }
  const priceResolutions = new Map(resolutionEntries(pricing.creditsPerImageByResolution));
  const costResolutions = new Map(resolutionEntries(cost.currency === "USD"
    ? cost.amountPerImageByResolution
    : cost.cnyPerImageByResolution));
  for (const resolution of ["2k", "1k", "4k", "8k", "768p", "1080p"]) {
    const sellPoints = priceResolutions.get(resolution);
    const costCny = costResolutions.get(resolution);
    if (sellPoints !== undefined && costCny !== undefined) return { sellPoints, costCny };
  }
  const standardPrice = objectValue(pricing.standard);
  const standardCost = objectValue(cost.standard);
  const tokenSell = firstNumber(standardPrice, ["inputCreditsPerMillion"]);
  const tokenCost = firstNumber(standardCost, ["upstreamInputCnyPer1m"]);
  if (tokenSell !== null && tokenCost !== null) return { sellPoints: tokenSell, costCny: tokenCost };
  const sellPoints = firstNumber(pricing, ["creditsPerSecond", "credits", "creditsPerRequest", "creditsPerImage"]);
  const costCny = firstNumber(cost, ["cnyPerSecond", "cnyPerRequest", "cnyPerImage"]);
  return sellPoints !== null && costCny !== null ? { sellPoints, costCny } : null;
}

export function marginPercent(pricing: JsonObject | null, cost: JsonObject | null) {
  const pair = representativePair(pricing, cost);
  if (!pair || pair.sellPoints <= 0 || isUnsupportedPrice(pair.sellPoints)) return null;
  const sellCny = pair.sellPoints / 100;
  return ((sellCny - pair.costCny) / sellCny) * 100;
}

export function marginDetails(pricing: JsonObject | null, cost: JsonObject | null) {
  const pair = representativePair(pricing, cost);
  if (!pair || pair.sellPoints <= 0 || isUnsupportedPrice(pair.sellPoints)) return null;
  const sellCny = pair.sellPoints / 100;
  const profitCny = sellCny - pair.costCny;
  return {
    sellPoints: pair.sellPoints,
    sellCny,
    costCny: pair.costCny,
    profitCny,
    marginPercent: (profitCny / sellCny) * 100,
  };
}

export type PriceDiffRow = {
  key: string;
  label: string;
  unit: string;
  before: number | string | null;
  after: number | string | null;
};

const pricingValueRows = (pricing: JsonObject | null) => {
  if (!pricing) return new Map<string, Omit<PriceDiffRow, "before" | "after"> & { value: number | string }>();
  const rows = new Map<string, Omit<PriceDiffRow, "before" | "after"> & { value: number | string }>();
  const add = (key: string, label: string, unit: string, value: unknown) => {
    const numeric = numberValue(value);
    if (numeric === null || isUnsupportedPrice(numeric)) return;
    rows.set(key, { key, label, unit, value: numeric });
  };
  const billingType = String(pricing.billingType || "");
  if (billingType === "token") {
    const standard = objectValue(pricing.standard);
    const extended = objectValue(pricing.extended);
    add("standard.input", "普通上下文 · 输入", "积分 / 1M", standard?.inputCreditsPerMillion);
    add("standard.output", "普通上下文 · 输出", "积分 / 1M", standard?.outputCreditsPerMillion);
    add("standard.cacheRead", "普通上下文 · 缓存读取", "积分 / 1M", standard?.cachedInputCreditsPerMillion);
    add("standard.cacheWrite", "普通上下文 · 缓存写入", "积分 / 1M", standard?.cacheWriteCreditsPerMillion);
    add("extended.input", "长上下文 · 输入", "积分 / 1M", extended?.inputCreditsPerMillion);
    add("extended.output", "长上下文 · 输出", "积分 / 1M", extended?.outputCreditsPerMillion);
    add("extended.cacheRead", "长上下文 · 缓存读取", "积分 / 1M", extended?.cachedInputCreditsPerMillion);
    add("extended.cacheWrite", "长上下文 · 缓存写入", "积分 / 1M", extended?.cacheWriteCreditsPerMillion);
  }
  for (const [resolution, value] of resolutionEntries(pricing.creditsPerImageByResolution)) {
    add(`image.${resolution.toLowerCase()}`, resolution.toUpperCase(), "积分 / 张", value);
  }
  for (const [resolution, qualities] of Object.entries(objectValue(pricing.creditsPerImageByResolutionQuality) || {})) {
    for (const [quality, value] of resolutionEntries(qualities)) add(`image.${resolution}.${quality}`, `${resolution.toUpperCase()} + ${quality}`, "积分", value);
  }
  for (const [operation, speeds] of Object.entries(objectValue(pricing.creditsPerOperation) || {})) {
    for (const [speed, value] of Object.entries(objectValue(speeds) || {})) {
      if (typeof value !== "string" || !imageOperationCreditPattern.test(value)) continue;
      const normalized = value.includes(".") ? value.replace(/0+$/, "").replace(/\.$/, "") : value;
      const key = `operation.${operation}.${speed}`;
      rows.set(key, { key, label: `${operation} · ${speed}`, unit: "积分 / 次", value: normalized });
    }
  }
  add("request", "每次请求", "积分 / 次", pricing.creditsPerRequest);
  add("image", "每张图片", "积分 / 张", pricing.creditsPerImage);
  if (billingType === "video_second") {
    add("video.second", "每秒视频", "积分 / 秒", pricing.creditsPerSecond ?? pricing.credits);
  } else if (billingType === "video_flat") {
    add("video.flat", "每条视频", "积分 / 条", pricing.creditsPerVideo);
  } else if (billingType === "video_duration") {
    for (const [duration, value] of resolutionEntries(pricing.creditsByDuration)) {
      add(`duration.${duration}`, `${duration} 秒`, "积分 / 条", value);
    }
    add("video.durationFallback", "备用每秒价格", "积分 / 秒", pricing.creditsPerSecond);
  } else if (billingType === "video_resolution_duration") {
    for (const [resolution, value] of resolutionEntries(pricing.creditsByResolution)) {
      add(`videoResolution.${resolution}`, resolution.toUpperCase(), "积分 / 秒", value);
    }
  }
  return rows;
};

export function priceDiffRows(current: JsonObject | null, pending: JsonObject | null) {
  const before = pricingValueRows(current);
  const after = pricingValueRows(pending);
  return Array.from(new Set([...before.keys(), ...after.keys()])).flatMap((key) => {
    const previous = before.get(key);
    const next = after.get(key);
    const beforeValue = previous?.value ?? null;
    const afterValue = next?.value ?? null;
    if (beforeValue === afterValue) return [];
    return [{
      key,
      label: next?.label ?? previous?.label ?? key,
      unit: next?.unit ?? previous?.unit ?? "积分",
      before: beforeValue,
      after: afterValue,
    }];
  });
}

export function humanModelStatus(model: AdminAiModelSummary) {
  if (model.status === "DRAFT") return "草稿";
  if (model.status === "RETIRED") return "已退役";
  if (!model.enabled) return "已停用";
  if (model.routingMode === "MANAGED" && !model.routes.some((route) => (
    route.enabled
    && route.upstreamAvailable
    && !["UNAVAILABLE", "UNHEALTHY", "DOWN", "FAILED", "DISABLED"].includes(route.healthStatus.toUpperCase())
    && Boolean(route.channel)
    && route.channel?.status === "ACTIVE"
  ))) return "无可用调用路由";
  if (!model.routes.some((route) => route.enabled)) return "无可用上游";
  if (!model.routes.some((route) => route.enabled && route.upstreamAvailable)) return "上游异常";
  return "正常";
}

export function lowestRouteCost(routes: AiModelRoute[]) {
  const candidates = routes.flatMap((route) => {
    const cost = route.costProfile;
    if (!cost) return [];
    const resolutions = resolutionEntries(cost.cnyPerImageByResolution);
    const standard = objectValue(cost.standard);
    const numeric = resolutions.find(([key]) => key.toLowerCase() === "2k")?.[1]
      ?? resolutions[0]?.[1]
      ?? firstNumber(standard, ["upstreamInputCnyPer1m"])
      ?? firstNumber(cost, ["amountPerSecond", "amountPerVideo", "cnyPerSecond", "cnyPerRequest", "cnyPerImage"]);
    return numeric === null || numeric === undefined ? [] : [{ route, numeric }];
  });
  return candidates.sort((left, right) => left.numeric - right.numeric)[0]?.route ?? null;
}

export function modelMatchesModality(model: AdminAiModelSummary, filter: "all" | AiModelModality) {
  return filter === "all" || model.modality === filter;
}

export function isModelCenterUnavailable(reason: unknown) {
  if (!reason || typeof reason !== "object") return false;
  return (reason as { status?: unknown }).status === 404;
}
