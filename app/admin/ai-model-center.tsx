"use client";

import { FormEvent, ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { AdminProvider } from "./admin-model";
import {
  billingTypesByModality,
  canonicalKeyDraft,
  capacityDraft,
  capacityFields,
  capacityValue,
  costSummary,
  effectiveDiscoveryModality,
  formatJson,
  humanModelStatus,
  imageRouteExecutionMode,
  imageResolutionKeys,
  imageSizes,
  imageAdapterConfigWithRequestParametersDraft,
  imageOperationPriceDraftFor,
  imageTaskOperations,
  imageTaskSpeeds,
  imageTaskExecutionConfigFor,
  isModelCenterUnavailable,
  isUnsupportedPrice,
  lowestRouteCost,
  marginDetails,
  marginPercent,
  maxCapacityTokens,
  modalityLabel,
  modelMatchesModality,
  normalizeCapabilityOption,
  normalizeCapabilityOptions,
  priceDiffRows,
  priceSummary,
  reasoningDraft,
  reasoningEfforts,
  withoutChatOverrides,
  validateAdapterConfigDraft,
  validateCapabilitiesDraft,
  validateCostProfileDraft,
  validateImageRouteExecutionDraft,
  validateImageTaskOperationsDraft,
  validateImageOperationPrices,
  validatePricingDraft,
  resolveVideoCostBillingType,
  videoBillingTypeOptions,
  videoCostDraftForBillingType,
  videoPricingDraftForBillingType,
  videoAdapterConfigFor,
  videoAdapterOptions,
  type AdminAiModelDetail,
  type AdminAiModelSummary,
  type AdminAiUsageModelBindings,
  type AdminLayerTasks,
  type AiUsageModelKey,
  type AiModelModality,
  type AiModelRoute,
  type AiUpstreamDiscovery,
  type CapabilityOptionKind,
  type ImageRouteExecutionMode,
  type ImageAdapterConfig,
  type JsonObject,
  type LayerTaskMode,
  type LayerTaskRouteConfig,
  type VideoBillingType,
} from "./ai-model-center-model";
import styles from "./admin.module.css";

type AdminRequest = <T>(path: string, options?: RequestInit) => Promise<T>;
type CenterView = "all" | AiModelModality | "usage" | "unmapped" | "archived";
type ArchivedModel = Omit<AdminAiModelSummary, "status"> & { status: "ARCHIVED" };
type ModelTarget = Pick<AdminAiModelSummary, "id" | "canonicalModelKey" | "displayName" | "updatedAt">;
type StatusFilter = "all" | "visible" | "hidden" | "enabled" | "disabled" | "no-route" | "cost-warning" | "pending";

type BasicDraft = {
  displayName: string;
  enabled: boolean;
  visible: boolean;
  sortOrder: string;
  status: "DRAFT" | "PUBLISHED" | "RETIRED";
  routingMode: "LEGACY" | "MANAGED";
  defaultRouteId: string;
};

type RouteDraft = {
  priority: string;
  costProfile: JsonObject;
  capabilitiesOverride: JsonObject | null;
  adapterKey: string;
  adapterConfig: ImageAdapterConfig | null;
  requestParametersDraft?: string;
  executionMode: ImageRouteExecutionMode;
  executionConfig: JsonObject | null;
};

type CreateDraft = {
  canonicalModelKey: string;
  displayName: string;
  modality: AiModelModality | "";
  billingType: string;
  capabilities: JsonObject;
  visible: boolean;
  enabled: boolean;
};

type DraftBundle = {
  basic: BasicDraft;
  capabilities: JsonObject;
  pricing: JsonObject;
  pricingMode: "MANUAL" | "MARKUP";
  markupMultiplier: string;
  routes: Record<string, RouteDraft>;
};

type SyncResult = {
  providers?: number;
  succeededProviders?: number;
  failedProviders?: number;
  discovered: number;
  mapped: number;
  unmapped: number;
  newModels: number;
  costChanges: number;
  statusChanges: number;
  changes?: Array<{
    kind: "NEW_MODEL" | "COST_CHANGED" | "STATUS_CHANGED";
    providerId: string;
    providerName: string;
    upstreamModelId: string;
    canonicalModelId: string | null;
    before: JsonObject | string | null;
    after: JsonObject | string | null;
  }>;
  failures?: Array<{ providerId: string; name: string; message: string }>;
};

type Confirmation = {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  action: () => Promise<void>;
};

type Props = {
  request: AdminRequest;
  providers: AdminProvider[];
  onError: (message: string) => void;
  onNotice: (message: string) => void;
};

const emptyBasic: BasicDraft = {
  displayName: "",
  enabled: false,
  visible: false,
  sortOrder: "100",
  status: "DRAFT",
  routingMode: "LEGACY",
  defaultRouteId: "",
};

const cloneObject = (value: JsonObject | null | undefined): JsonObject => (
  JSON.parse(JSON.stringify(value ?? {})) as JsonObject
);

const objectValue = (value: unknown): JsonObject => (
  value && typeof value === "object" && !Array.isArray(value) ? value as JsonObject : {}
);

const stringArray = (value: unknown) => (
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []
);

const numberArray = (value: unknown) => (
  Array.isArray(value)
    ? value.map(Number).filter((item) => Number.isFinite(item))
    : []
);

const textValue = (value: unknown) => {
  if (value === null || value === undefined || isUnsupportedPrice(value)) return "";
  return String(value);
};

const reasonMessage = (reason: unknown, fallback: string) => (
  reason instanceof Error ? reason.message : fallback
);

const operationErrorMessage = (reason: unknown, fallback: string) => {
  const message = reasonMessage(reason, fallback);
  const status = reason && typeof reason === "object" ? (reason as { status?: number }).status : undefined;
  if (message === "Move internal usage bindings before archiving this model") {
    return "该模型仍被任务使用，请先在「任务模型」中更换绑定并保存。";
  }
  if (status !== 409) return message;
  if (["Model configuration was modified by another administrator", "Model is already archived", "Model is not archived"].includes(message)) {
    return "模型状态或配置已变更，请刷新页面，核对后再操作。";
  }
  if (message === "A manually managed alias conflicts with this route mapping") {
    return "该上游模型名与手动维护的兼容名称冲突，请先处理该兼容名称后再映射。";
  }
  if (message === "The route alias belongs to a different model") {
    return "该渠道的兼容名称已属于其他模型，请刷新并检查模型映射。";
  }
  if (message === "Upstream mapping was modified by another administrator") {
    return "该上游模型已被映射或不再处于待映射状态，请刷新后确认当前映射。";
  }
  return message;
};

const jsonObjectOrNull = (value: unknown) => (
  value && typeof value === "object" && !Array.isArray(value) ? value as JsonObject : null
);

const discoveryCapabilitySummary = (discovery: AiUpstreamDiscovery) => {
  const capabilities = discovery.capabilities ?? {};
  const resolutions = stringArray(capabilities.supportedResolutions);
  const durations = numberArray(capabilities.supportedDurations);
  const flags = [
    capabilities.supportsReferenceImage ? "参考图" : "",
    capabilities.supportsVideoReference ? "参考视频" : "",
    capabilities.supportsAudioReference ? "参考音频" : "",
    capabilities.supportsTools ? "工具" : "",
  ].filter(Boolean);
  const fallbackResolution = Array.isArray(discovery.resolution)
    ? discovery.resolution.map(String)
    : typeof discovery.resolution === "string" ? [discovery.resolution] : [];
  const fallbackDuration = Array.isArray(discovery.duration)
    ? discovery.duration.map((item) => `${item}秒`)
    : [];
  return [...(resolutions.length ? resolutions.map((item) => item.toUpperCase()) : fallbackResolution), ...durations.map((item) => `${item}秒`), ...fallbackDuration, ...flags].join(" · ") || "等待运营确认";
};

const operationalRoute = (route: AiModelRoute) => (
  route.enabled
  && route.upstreamAvailable
  && !["UNAVAILABLE", "UNHEALTHY", "DOWN", "FAILED", "DISABLED"].includes(route.healthStatus.toUpperCase())
  && (!route.channel || route.channel.status === "ACTIVE")
);
const operationalManagedRoute = (route: AiModelRoute) => operationalRoute(route) && Boolean(route.channel);

const routeState = (route: AiModelRoute) => {
  if (!route.enabled) return "渠道已停用";
  if (!route.upstreamAvailable) return "上游不可用";
  if (route.channel && route.channel.status !== "ACTIVE") return "渠道已停用";
  return route.healthStatus === "HEALTHY" ? "正常" : route.healthStatus === "UNKNOWN" ? "状态待确认" : "上游异常";
};

const formatDateTime = (value?: string | null) => (
  value ? new Date(value).toLocaleString("zh-CN") : "-"
);

const formatMargin = (value: number | null) => (
  value === null ? "待计算" : `${new Intl.NumberFormat("zh-CN", { maximumFractionDigits: 1 }).format(value)}%`
);

const formatCurrency = (value: number) => new Intl.NumberFormat("zh-CN", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 6,
}).format(value);

const stripUnsupportedPriceValues = (value: unknown, key = ""): unknown => {
  if (key === "creditsPerOperation") return value;
  if (Array.isArray(value)) return value.map((item) => stripUnsupportedPriceValues(item, key));
  if (!value || typeof value !== "object") {
    return /credits/i.test(key) && isUnsupportedPrice(value) ? "" : value;
  }
  return Object.fromEntries(Object.entries(value as JsonObject).map(([childKey, item]) => [
    childKey,
    stripUnsupportedPriceValues(item, childKey),
  ]));
};

const priceDraftFor = (detail: AdminAiModelDetail) => {
  const source = detail.pricing?.pendingPrice ?? detail.pricing?.currentVersion?.pricing ?? { billingType: detail.billingType };
  const next = cloneObject(stripUnsupportedPriceValues(source) as JsonObject);
  next.billingType = String(next.billingType || detail.billingType);
  return next;
};

const imageAdapterOptions: Array<{ value: string; label: string }> = [
  { value: "", label: "兼容旧逻辑 / Legacy" },
  { value: "GPT_IMAGE", label: "GPT Image" },
  { value: "NANO_BANANA", label: "Nano Banana" },
  { value: "GEMINI_NATIVE_IMAGE", label: "Gemini Native / Nano Banana" },
  { value: "SEEDREAM_IMAGES_API", label: "Seedream Images API" },
  { value: "GROK_IMAGES_API", label: "Grok Images API" },
  { value: "GENERIC_OPENAI_IMAGE", label: "Generic OpenAI Images" },
];

const imageAdapterConfigFor = (
  adapterKey: string,
  current: JsonObject | null,
): JsonObject | null => {
  if (adapterKey === "SEEDREAM_IMAGES_API") return {
    resolutionParameter: "none",
    resolutionValueMode: "label",
    aspectRatioParameter: "none",
    async: "inherit",
    generationEndpoint: "/v1/images/generations",
    editEndpoint: "/v1/images/edits",
    ...cloneObject(current),
  };
  if (adapterKey === "GROK_IMAGES_API") return {
    resolutionParameter: "none",
    resolutionValueMode: "label",
    aspectRatioParameter: "none",
    generationEndpoint: "/v1/images/generations",
    ...cloneObject(current),
  };
  if (adapterKey === "GENERIC_OPENAI_IMAGE") return {
    generationEndpoint: "/v1/images/generations",
    ...cloneObject(current),
  };
  return null;
};

const routeDraftsFor = (routes: AiModelRoute[]): Record<string, RouteDraft> => Object.fromEntries(routes.map((route) => [route.id, {
  priority: String(route.priority),
  costProfile: cloneObject(route.costProfile ?? { currency: "CNY" }),
  capabilitiesOverride: route.capabilitiesOverride === null
    ? null
    : cloneObject(route.capabilitiesOverride),
  adapterKey: route.adapterKey ?? "",
  adapterConfig: route.adapterConfig == null ? null : cloneObject(route.adapterConfig),
  executionMode: imageRouteExecutionMode(route.executionMode),
  executionConfig: route.executionConfig == null ? null : cloneObject(route.executionConfig),
}]));

const bundleSignature = (bundle: DraftBundle) => JSON.stringify(bundle);

const setPath = (source: JsonObject, path: string[], value: unknown) => {
  const next = cloneObject(source);
  let cursor = next;
  path.slice(0, -1).forEach((key) => {
    cursor[key] = cloneObject(objectValue(cursor[key]));
    cursor = cursor[key] as JsonObject;
  });
  cursor[path[path.length - 1]!] = value;
  return next;
};

const getPath = (source: JsonObject, path: string[]) => {
  let cursor: unknown = source;
  for (const key of path) cursor = objectValue(cursor)[key];
  return cursor;
};

// Sending an unchanged cost marks an automatically priced route as manually priced.
function routeCostForSave(modality: AiModelModality | undefined, draft: JsonObject, initial?: JsonObject) {
  if (modality === "chat" && JSON.stringify(draft) === JSON.stringify(initial)) return undefined;
  return withoutBlankValues(draft) as JsonObject;
}

const withoutBlankValues = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map(withoutBlankValues);
  if (!value || typeof value !== "object") return typeof value === "string" ? value.trim() : value;
  return Object.fromEntries(Object.entries(value as JsonObject).flatMap(([key, item]) => {
    const cleaned = withoutBlankValues(item);
    if (cleaned === "" || cleaned === undefined || cleaned === null) return [];
    if (cleaned && typeof cleaned === "object" && !Array.isArray(cleaned) && !Object.keys(cleaned).length) return [];
    return [[key, cleaned]];
  }));
};

const has8k = (capabilities?: JsonObject) =>
  stringArray(capabilities?.supportedResolutions).some(item => item.toLowerCase() === "8k");

function check8kActivation(detail: AdminAiModelDetail, capabilities: JsonObject) {
  if (detail.modality !== "image" || detail.billingType !== "image_resolution"
    || !has8k(capabilities) || has8k(detail.capabilities)) return;
  const current = detail.pricing?.currentVersion?.pricing;
  if (!current) return;
  const price = objectValue(current.creditsPerImageByResolution)["8k"];
  if (!textValue(price).trim()) {
    throw new Error("请先在「用户售价」保留现有价格并补齐 8K 售价，保存为待发布并发布新价格，再勾选 8K 并保存能力。");
  }
}

const normalizedPrice = (detail: AdminAiModelDetail, capabilities: JsonObject, pricing: JsonObject) => {
  const selectedBillingType = detail.modality === "video"
    ? String(pricing.billingType || detail.billingType)
    : detail.billingType;
  if (!billingTypesByModality[detail.modality].includes(selectedBillingType)) {
    throw new Error("计费方式与模型类型不匹配");
  }
  const selectedPricing = detail.modality === "video"
    ? videoPricingDraftForBillingType(pricing, selectedBillingType as VideoBillingType)
    : { ...pricing, billingType: selectedBillingType };
  if (selectedPricing.creditsPerOperation !== undefined) validateImageOperationPrices(selectedPricing.creditsPerOperation);
  const cleaned = withoutBlankValues(selectedPricing) as JsonObject;
  validatePricingDraft(cleaned);
  if (selectedBillingType === "token") {
    const standard = objectValue(cleaned.standard);
    const extended = objectValue(cleaned.extended);
    const keys = ["inputCreditsPerMillion", "outputCreditsPerMillion", "cachedInputCreditsPerMillion", "cacheWriteCreditsPerMillion"];
    if (!keys.every((key) => textValue(standard[key])) || !keys.every((key) => textValue(extended[key]))) {
      throw new Error("请完整填写普通上下文和长上下文的四项价格");
    }
  }
  if (selectedBillingType === "image_resolution") {
    const prices = objectValue(cleaned.creditsPerImageByResolution);
    const supported = stringArray(capabilities.supportedResolutions).map((item) => item.toLowerCase());
    const required = supported.length ? supported : ["2k", "4k"];
    if (!required.every((resolution) => textValue(prices[resolution]))) {
      throw new Error(`请填写所有支持分辨率的图片售价：${required.map((item) => item.toUpperCase()).join("、")}`);
    }
  }
  if (selectedBillingType === "image_flat" && !textValue(cleaned.creditsPerRequest)) {
    throw new Error("请填写每次图片请求售价");
  }
  if (selectedBillingType === "image_count" && !textValue(cleaned.creditsPerImage)) {
    throw new Error("请填写每张图片售价");
  }
  if ((selectedBillingType === "request" || selectedBillingType === "music_flat") && !textValue(cleaned.creditsPerRequest)) throw new Error("请填写每次请求售价");
  if (selectedBillingType === "video_second") {
    const credits = cleaned.creditsPerSecond ?? cleaned.credits;
    if (!textValue(credits)) throw new Error("请填写每秒视频售价");
    cleaned.creditsPerSecond = credits;
  }
  if (selectedBillingType === "video_flat" && !textValue(cleaned.creditsPerVideo)) {
    throw new Error("请填写每条视频售价");
  }
  if (selectedBillingType === "video_duration") {
    const durations = objectValue(cleaned.creditsByDuration);
    const supported = numberArray(capabilities.supportedDurations).map(String);
    if (!Object.keys(durations).length && !textValue(cleaned.creditsPerSecond)) {
      throw new Error("请至少填写一项时长价格或每秒价格");
    }
    if (!textValue(cleaned.creditsPerSecond)) {
      const missing = supported.filter((duration) => !textValue(durations[duration]));
      if (missing.length) throw new Error(`${missing.join("、")} 秒尚未配置价格`);
    }
    if (supported.length) {
      cleaned.creditsByDuration = Object.fromEntries(supported.flatMap((duration) => (
        textValue(durations[duration]) ? [[duration, durations[duration]]] : []
      )));
    }
  }
  if (selectedBillingType === "video_resolution_duration") {
    const prices = objectValue(cleaned.creditsByResolution);
    const supported = normalizeCapabilityOptions(stringArray(capabilities.supportedResolutions), "resolution");
    if (!supported.length) throw new Error("请先配置模型支持的分辨率");
    const missing = supported.filter((resolution) => !textValue(prices[resolution]));
    if (missing.length) throw new Error(`${missing.map((item) => item.toUpperCase()).join("、")} 尚未配置价格`);
    cleaned.creditsByResolution = Object.fromEntries(supported.map((resolution) => [resolution, prices[resolution]]));
    const referencePrices = objectValue(cleaned.referenceVideoCreditsByResolution);
    if (Object.keys(referencePrices).length) {
      cleaned.referenceVideoCreditsByResolution = Object.fromEntries(supported.flatMap((resolution) => (
        textValue(referencePrices[resolution]) ? [[resolution, referencePrices[resolution]]] : []
      )));
    }
  }
  return cleaned;
};

const defaultCapabilities = (modality: AiModelModality): JsonObject => modality === "audio" ? { outputAssetType: "audio", billingMode: "per_request" } : modality === "image" ? {
  supportedResolutions: ["2k", "4k"],
  supportedAspectRatios: ["1:1", "3:4", "4:3", "9:16", "16:9"],
  minReferenceImages: 0,
  maxReferenceImages: 9,
  maxOutputs: 4,
  supportsReferenceImage: true,
  supportsTransparentBackground: false,
  supportedOutputFormats: ["jpg", "png"],
} : modality === "video" ? {
  supportedResolutions: ["720p", "1080p"],
  defaultResolution: "720p",
  durationMode: "list",
  supportedDurations: [5, 10],
  defaultDurationSeconds: 5,
  aspectRatioMode: "list",
  supportedAspectRatios: ["1:1", "16:9", "9:16"],
  defaultAspectRatio: "16:9",
  supportsTextPrompt: true,
  minReferenceImages: 0,
  maxReferenceImages: 9,
  minReferenceVideos: 0,
  maxReferenceVideos: 3,
  minReferenceAudios: 0,
  maxReferenceAudios: 3,
  supportsReferenceImage: true,
  supportsReferenceVideo: true,
  supportsReferenceAudio: true,
  supportsFirstFrame: true,
  supportsLastFrame: true,
  supportsFirstLastFrame: false,
  supportedInputModes: ["TEXT", "IMAGE", "REF"],
  maxOutputs: 4,
} : {
  contextTiers: [{ maxInputTokens: 272000 }, { minInputTokens: 272001 }],
};

const createDraftFor = (discovery: AiUpstreamDiscovery): CreateDraft => {
  const modality = effectiveDiscoveryModality(discovery) ?? "";
  return {
    canonicalModelKey: canonicalKeyDraft(discovery.upstreamModelId) || `model-${discovery.id.slice(-12)}`,
    displayName: discovery.upstreamModelId,
    modality,
    billingType: modality ? billingTypesByModality[modality][0]! : "",
    capabilities: Object.keys(discovery.capabilities ?? {}).length
      ? withoutChatOverrides(cloneObject(discovery.capabilities), "discovery")
      : modality ? defaultCapabilities(modality) : {},
    visible: false,
    enabled: false,
  };
};

function ToggleChoices({
  label,
  values,
  selected,
  onChange,
}: {
  label: string;
  values: Array<{ value: string; label: string }>;
  selected: string[];
  onChange: (next: string[]) => void;
}) {
  return (
    <fieldset className={styles.choiceField}>
      <legend>{label}</legend>
      <div>
        {values.map((item) => (
          <label key={item.value}>
            <input
              type="checkbox"
              checked={selected.includes(item.value)}
              onChange={(event) => onChange(event.target.checked
                ? [...selected, item.value]
                : selected.filter((value) => value !== item.value))}
            />
            <span>{item.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function EditableCapabilityChoices({
  label,
  presets,
  selected,
  kind,
  onChange,
}: {
  label: string;
  presets: string[];
  selected: string[];
  kind: CapabilityOptionKind;
  onChange: (next: string[]) => void;
}) {
  const [custom, setCustom] = useState("");
  const [validation, setValidation] = useState("");
  const normalized = normalizeCapabilityOptions(selected.map(String), kind);
  const presetValues = presets.map((value) => normalizeCapabilityOption(value, kind));
  const addCustom = () => {
    try {
      const next = normalizeCapabilityOption(custom, kind);
      onChange(Array.from(new Set([...normalized, next])));
      setCustom("");
      setValidation("");
    } catch (reason) {
      setValidation(reasonMessage(reason, "自定义规格无效"));
    }
  };
  return (
    <fieldset className={`${styles.choiceField} ${styles.editableChoiceField}`}>
      <legend>{label}</legend>
      <div className={styles.choicePresets}>
        {presetValues.map((value, index) => (
          <label key={value}>
            <input
              type="checkbox"
              checked={normalized.includes(value)}
              onChange={(event) => onChange(event.target.checked
                ? Array.from(new Set([...normalized, value]))
                : normalized.filter((item) => item !== value))}
            />
            <span>{kind === "duration" ? `${value} 秒` : presets[index]}</span>
          </label>
        ))}
      </div>
      <div className={styles.choiceChips}>
        {normalized.map((value) => (
          <button key={value} type="button" onClick={() => onChange(normalized.filter((item) => item !== value))}>
            {kind === "duration" ? `${value} 秒` : value.toUpperCase()} <span aria-hidden="true">×</span>
          </button>
        ))}
      </div>
      <div className={styles.customChoiceInput}>
        <input
          value={custom}
          onChange={(event) => setCustom(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              addCustom();
            }
          }}
          placeholder={kind === "resolution" ? "例如 864p 或 1280x768" : kind === "duration" ? "例如 20" : "例如 21:9"}
        />
        <button type="button" onClick={addCustom}>+ 添加规格</button>
      </div>
      {validation && <small className={styles.choiceValidation}>{validation}</small>}
    </fieldset>
  );
}

function SwitchField({ label, hint, checked, onChange }: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className={styles.switchField}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span aria-hidden="true" />
      <b>{label}<small>{hint}</small></b>
    </label>
  );
}

function CapabilitiesEditor({ modality, value, onChange, compact = false, route = false, inherited = {} }: {
  modality: AiModelModality;
  value: JsonObject;
  inherited?: JsonObject;
  onChange: (next: JsonObject) => void;
  compact?: boolean;
  route?: boolean;
}) {
  const update = (key: string, next: unknown) => onChange({ ...value, [key]: next });
  const updateReferenceSupport = (
    supportKey: string,
    minKey: string,
    maxKey: string,
    supported: boolean,
  ) => onChange({
    ...value,
    [supportKey]: supported,
    ...(!supported ? { [minKey]: 0, [maxKey]: 0 } : {}),
  });
  if (modality === "audio") return <div className={styles.protocolNotice}>输出音频资产，每次请求计费一次。失败或超时不会自动重发。</div>;
  if (modality === "chat") {
    const selectedEfforts = reasoningEfforts.filter(item => stringArray(value.supportedReasoningEfforts).includes(item));
    const tiers = Array.isArray(value.contextTiers) ? value.contextTiers.map(objectValue) : [];
    const standard = tiers[0] ?? {};
    const extended = tiers[1] ?? {};
    const updateTier = (index: number, key: string, next: string) => {
      const updated = [cloneObject(standard), cloneObject(extended)];
      updated[index] = { ...updated[index], [key]: Number(next) || 0 };
      update("contextTiers", updated);
    };
    return (
      <div className={styles.structuredForm} data-compact={compact}>
        <header><strong>上下文预算</strong><small>单位为 Token</small></header>
        <div className={styles.tokenFields}>
          {capacityFields.map(({ key, label, min }) => {
            const modelValue = capacityValue(inherited, key);
            return <label key={key}>
              <strong>{label}</strong>
              <input type="number" aria-label={label} min={min} max={maxCapacityTokens} step={1}
                placeholder={route ? (modelValue ? `继承模型 · ${modelValue}` : "继承模型") : "未声明"}
                value={capacityValue(value, key)}
                onChange={event => onChange(capacityDraft(value, key, event.target.value))} />
            </label>;
          })}
          <small>{route
            ? "单项留空即继承模型。渠道只能收紧上限，不能扩大模型或上游声明的容量。"
            : "按模型与所有可用渠道声明的最小值计算。容量未知时，桌面端使用 128,000 Token 兼容预算。"}</small>
        </div>
        <header><strong>计费分档</strong><small>独立于上下文预算</small></header>
        <div className={styles.tokenFields}>
          <label><strong>普通上下文上限</strong><input type="number" min={1} value={String(standard.maxInputTokens ?? "")} onChange={(event) => updateTier(0, "maxInputTokens", event.target.value)} /><small>输入 Token</small></label>
          <label><strong>长上下文起点</strong><input type="number" min={1} value={String(extended.minInputTokens ?? "")} onChange={(event) => updateTier(1, "minInputTokens", event.target.value)} /><small>输入 Token</small></label>
        </div>
        <div className={styles.switchGrid}>
          <SwitchField label="支持图片输入" hint="确认上游支持识图后开启，可用于图片分析" checked={value.supportsVision === true} onChange={(next) => update("supportsVision", next)} />
          {Object.hasOwn(value, "supportsCaching") && <SwitchField label="支持缓存" hint="展示真实服务端能力" checked={Boolean(value.supportsCaching)} onChange={(next) => update("supportsCaching", next)} />}
          {Object.hasOwn(value, "supportsTools") && <SwitchField label="支持工具" hint="允许模型调用工具" checked={Boolean(value.supportsTools)} onChange={(next) => update("supportsTools", next)} />}
        </div>
        <div className={styles.formGrid}>
          <label><strong>聊天接口</strong>
            <select value={String(value.chatProtocol ?? (route ? "" : "chat_completions"))}
              onChange={event => {
                const next = { ...value };
                if (event.target.value) next.chatProtocol = event.target.value;
                else delete next.chatProtocol;
                onChange(next);
              }}>
              {route && <option value="">继承模型设置</option>}
              <option value="chat_completions">Chat Completions · /v1/chat/completions</option>
              <option value="responses">Responses · /v1/responses</option>
            </select>
            <small>按渠道实际支持的协议选择。渠道设置优先。</small>
          </label>
        </div>
        <ToggleChoices label={route ? "渠道支持的推理强度" : "推理强度"}
          values={reasoningEfforts.map(item => ({ value: item, label: item }))}
          selected={selectedEfforts}
          onChange={items => onChange(reasoningDraft(value, items, route ? "" : value.defaultReasoningEffort))} />
        {route && value.supportedReasoningEfforts !== undefined && (
          <button type="button" className={styles.ghost} onClick={() => {
            const next = { ...value };
            delete next.supportedReasoningEfforts;
            delete next.defaultReasoningEffort;
            onChange(next);
          }}>恢复继承模型推理强度</button>
        )}
        {!route && <div className={styles.formGrid}>
          <label><strong>默认等级</strong>
            <select disabled={!selectedEfforts.length} value={String(value.defaultReasoningEffort ?? "")}
              onChange={event => onChange(reasoningDraft(value, selectedEfforts, event.target.value))}>
              <option value="">自动</option>
              {selectedEfforts.map(item => <option key={item} value={item}>{item}</option>)}
            </select>
            <small>自动沿用上游默认值。none 会明确发送给上游。</small>
          </label>
        </div>}
        <div className={styles.protocolNotice}>{route
          ? value.supportedReasoningEfforts === undefined ? "当前继承模型的推理强度。勾选后仅保留渠道支持的档位。" : "客户端只显示模型和所有可用渠道共同支持的档位。清空本渠道选项将关闭选择。"
          : "只勾选上游实际支持的档位。未勾选时客户端隐藏选择器。Chat Completions 发送 reasoning_effort，Responses 发送 reasoning.effort。高档位可能增加耗时和积分用量。"}</div>
      </div>
    );
  }
  const imageResolutions = imageSizes.map(label => ({ value: label.toLowerCase(), label }));
  const durationMode = ["list", "range", "fixed"].includes(String(value.durationMode))
    ? String(value.durationMode)
    : "list";
  const durationRange = objectValue(value.durationRange);
  const aspectRatioMode = ["list", "any", "unspecified"].includes(String(value.aspectRatioMode))
    ? String(value.aspectRatioMode)
    : "list";
  return (
    <div className={styles.structuredForm} data-compact={compact}>
      {modality === "image" ? <>
        <ToggleChoices label="支持质量" values={["low", "medium", "high", "xhigh", "max"].map(value => ({ value, label: value }))} selected={stringArray(value.supportedQualities)} onChange={(next) => onChange({ ...value, supportedQualities: next, qualityParameter: value.qualityParameter || "quality" })} />
        <div className={styles.formGrid}>
          <label><strong>质量参数名</strong><input aria-label="质量参数名" value={String(value.qualityParameter || "quality")} onChange={(event) => update("qualityParameter", event.target.value)} /></label>
          <label><strong>结果模式</strong><select aria-label="结果模式" value={String(value.outputMode || "single_asset")} onChange={(event) => update("outputMode", event.target.value)}><option value="single_asset">单图片</option><option value="multiple_assets">多图片资产</option></select></label>
          <label><strong>最大结果图片数</strong><input aria-label="最大结果图片数" type="number" min={1} max={16} value={Number(value.maxOutputImages || 1)} onChange={(event) => update("maxOutputImages", Number(event.target.value))} /></label>
          <label><strong>图片计费模式</strong><select aria-label="图片计费模式" value={String(value.billingMode || "")} onChange={(event) => update("billingMode", event.target.value || undefined)}><option value="">沿用价格计费方式</option><option value="per_request">每次请求</option><option value="per_image">每张图片</option></select></label>
        </div>
        <ToggleChoices label="支持分辨率" values={imageResolutions} selected={stringArray(value.supportedResolutions).map(item => item.toLowerCase())} onChange={(next) => update("supportedResolutions", next)} />
        <ToggleChoices label="支持比例" values={["1:1", "3:4", "4:3", "9:16", "16:9"].map((item) => ({ value: item, label: item }))} selected={stringArray(value.supportedAspectRatios)} onChange={(next) => update("supportedAspectRatios", next)} />
      </> : <>
        <EditableCapabilityChoices label="支持分辨率" presets={["480p", "540p", "576p", "720p", "768p", "1080p", "1440p", "2k", "4k"]} selected={stringArray(value.supportedResolutions)} kind="resolution" onChange={(next) => update("supportedResolutions", next)} />
        <div className={styles.formGrid}>
          <label><strong>默认分辨率</strong><select value={String(value.defaultResolution ?? "")} onChange={(event) => update("defaultResolution", event.target.value)}><option value="">未设置</option>{stringArray(value.supportedResolutions).map((item) => <option key={item} value={item}>{item.toUpperCase()}</option>)}</select></label>
          <label><strong>时长模式</strong><select value={durationMode} onChange={(event) => {
            const nextMode = event.target.value;
            if (nextMode === "fixed") {
              const fixed = numberArray(value.supportedDurations)[0]
                || Number(value.defaultDurationSeconds)
                || Number(durationRange.min)
                || 1;
              onChange({ ...value, durationMode: nextMode, supportedDurations: [fixed], defaultDurationSeconds: fixed });
              return;
            }
            if (nextMode === "range") {
              const fallback = Number(value.defaultDurationSeconds) || numberArray(value.supportedDurations)[0] || 1;
              onChange({
                ...value,
                durationMode: nextMode,
                durationRange: Object.keys(durationRange).length > 0
                  ? durationRange
                  : { min: fallback, max: fallback, step: 1 },
                defaultDurationSeconds: fallback,
              });
              return;
            }
            onChange({ ...value, durationMode: nextMode });
          }}><option value="list">离散值</option><option value="range">连续范围</option><option value="fixed">固定时长</option></select></label>
        </div>
        {durationMode === "list" && <EditableCapabilityChoices label="支持时长" presets={["3", "4", "5", "6", "8", "10", "12", "15", "30"]} selected={numberArray(value.supportedDurations).map(String)} kind="duration" onChange={(next) => update("supportedDurations", next.map(Number))} />}
        {durationMode === "fixed" && <div className={styles.formGrid}><label><strong>固定秒数</strong><input type="number" min={1} max={600} value={textValue(numberArray(value.supportedDurations)[0] ?? value.defaultDurationSeconds ?? "")} onChange={(event) => onChange({ ...value, supportedDurations: [Number(event.target.value)], defaultDurationSeconds: Number(event.target.value) })} /></label></div>}
        {durationMode === "range" && <div className={styles.formGrid}>
          <label><strong>最短秒数</strong><input type="number" min={1} max={600} value={textValue(durationRange.min)} onChange={(event) => update("durationRange", { ...durationRange, min: Number(event.target.value) })} /></label>
          <label><strong>最长秒数</strong><input type="number" min={1} max={600} value={textValue(durationRange.max)} onChange={(event) => update("durationRange", { ...durationRange, max: Number(event.target.value) })} /></label>
          <label><strong>步长</strong><input type="number" min={1} max={600} value={textValue(durationRange.step ?? 1)} onChange={(event) => update("durationRange", { ...durationRange, step: Number(event.target.value) })} /></label>
        </div>}
        {durationMode !== "fixed" && <div className={styles.formGrid}><label><strong>默认时长</strong><input type="number" min={1} max={600} value={textValue(value.defaultDurationSeconds)} onChange={(event) => update("defaultDurationSeconds", Number(event.target.value))} /><small>必须属于上方允许范围</small></label></div>}
        <div className={styles.formGrid}>
          <label><strong>比例模式</strong><select value={aspectRatioMode} onChange={(event) => {
            const nextMode = event.target.value;
            if (nextMode === "unspecified") {
              const next: JsonObject = { ...value, aspectRatioMode: nextMode };
              delete next.defaultAspectRatio;
              onChange(next);
              return;
            }
            onChange({ ...value, aspectRatioMode: nextMode });
          }}><option value="list">指定列表</option><option value="any">任意合法 W:H</option><option value="unspecified">上游未确认</option></select></label>
          {aspectRatioMode !== "unspecified" && <label><strong>默认比例</strong><input value={String(value.defaultAspectRatio ?? "")} onChange={(event) => update("defaultAspectRatio", event.target.value)} placeholder="例如 16:9" /></label>}
        </div>
        {aspectRatioMode === "list" && <EditableCapabilityChoices label="支持比例" presets={["1:1", "3:4", "4:3", "9:16", "16:9", "21:9"]} selected={stringArray(value.supportedAspectRatios)} kind="aspectRatio" onChange={(next) => update("supportedAspectRatios", next)} />}
      </>}
      <div className={styles.formGrid}>
        <label><strong>最少参考图</strong><input type="number" min={0} max={32} value={textValue(value.minReferenceImages ?? 0)} onChange={(event) => update("minReferenceImages", Number(event.target.value))} /></label>
        <label><strong>最大参考图</strong><input type="number" min={0} max={32} value={textValue(value.maxReferenceImages ?? 0)} onChange={(event) => update("maxReferenceImages", Number(event.target.value))} /></label>
        {modality === "video" && <label><strong>最大参考视频</strong><input type="number" min={0} max={10} value={textValue(value.maxReferenceVideos ?? 0)} onChange={(event) => update("maxReferenceVideos", Number(event.target.value))} /></label>}
        {modality === "video" && <label><strong>最少参考视频</strong><input type="number" min={0} max={10} value={textValue(value.minReferenceVideos ?? 0)} onChange={(event) => update("minReferenceVideos", Number(event.target.value))} /></label>}
        {modality === "video" && <label><strong>最大参考音频</strong><input type="number" min={0} max={10} value={textValue(value.maxReferenceAudios ?? 0)} onChange={(event) => update("maxReferenceAudios", Number(event.target.value))} /></label>}
        {modality === "video" && <label><strong>最少参考音频</strong><input type="number" min={0} max={10} value={textValue(value.minReferenceAudios ?? 0)} onChange={(event) => update("minReferenceAudios", Number(event.target.value))} /></label>}
        <label><strong>最大输出数量</strong><input type="number" min={1} max={16} value={textValue(value.maxOutputs ?? 1)} onChange={(event) => update("maxOutputs", Number(event.target.value))} /></label>
      </div>
      <div className={styles.switchGrid}>
        <SwitchField label="支持参考图" hint="允许上传图片作为输入" checked={Boolean(value.supportsReferenceImage)} onChange={(next) => updateReferenceSupport("supportsReferenceImage", "minReferenceImages", "maxReferenceImages", next)} />
        {modality === "image" && <SwitchField label="原生图片编辑" hint="关闭时通过生成接口发送参考图" checked={value.supportsImageEdit !== false} onChange={next => update("supportsImageEdit", next)} />}
        {modality === "image" && <SwitchField label="透明背景" hint="允许输出透明 PNG" checked={Boolean(value.supportsTransparentBackground)} onChange={(next) => update("supportsTransparentBackground", next)} />}
        {modality === "video" && <SwitchField label="支持文字提示" hint="允许 text-to-video" checked={value.supportsTextPrompt !== false} onChange={(next) => update("supportsTextPrompt", next)} />}
        {modality === "video" && <SwitchField label="支持参考视频" hint="允许视频参考输入" checked={Boolean(value.supportsReferenceVideo ?? value.supportsVideoReference)} onChange={(next) => updateReferenceSupport("supportsReferenceVideo", "minReferenceVideos", "maxReferenceVideos", next)} />}
        {modality === "video" && <SwitchField label="支持参考音频" hint="允许音频参考输入" checked={Boolean(value.supportsReferenceAudio ?? value.supportsAudioReference)} onChange={(next) => updateReferenceSupport("supportsReferenceAudio", "minReferenceAudios", "maxReferenceAudios", next)} />}
        {modality === "video" && <SwitchField label="支持首帧" hint="允许单独提供首帧" checked={Boolean(value.supportsFirstFrame)} onChange={(next) => update("supportsFirstFrame", next)} />}
        {modality === "video" && <SwitchField label="支持尾帧" hint="允许单独提供尾帧" checked={Boolean(value.supportsLastFrame)} onChange={(next) => update("supportsLastFrame", next)} />}
        {modality === "video" && <SwitchField label="支持首尾帧" hint="允许首帧与尾帧控制" checked={Boolean(value.supportsFirstLastFrame)} onChange={(next) => update("supportsFirstLastFrame", next)} />}
      </div>
      {modality === "image" ? (
        <ToggleChoices label="输出格式" values={["jpg", "png", "webp", "gif"].map((item) => ({ value: item, label: item.toUpperCase() }))} selected={stringArray(value.supportedOutputFormats)} onChange={(next) => update("supportedOutputFormats", next)} />
      ) : (
        <ToggleChoices label="输入模式" values={[
          { value: "TEXT", label: "文生视频" },
          { value: "IMAGE", label: "图生视频" },
          { value: "REF", label: "参考模式" },
          { value: "FLF", label: "首尾帧" },
        ]} selected={stringArray(value.supportedInputModes)} onChange={(next) => update("supportedInputModes", next)} />
      )}
    </div>
  );
}

function NumericInput({ label, unit, value, onChange, disabled = false }: {
  label: string;
  unit: string;
  value: unknown;
  onChange: (next: string) => void;
  disabled?: boolean;
}) {
  return (
    <label className={styles.numberField} data-disabled={disabled}>
      <strong>{label}</strong>
      {disabled ? <span>不支持</span> : <div><input inputMode="decimal" value={textValue(value)} onChange={(event) => onChange(event.target.value)} placeholder="未设置" /><small>{unit}</small></div>}
    </label>
  );
}

export function PricingEditor({ detail, capabilities, value, onChange }: {
  detail: AdminAiModelDetail;
  capabilities: JsonObject;
  value: JsonObject;
  onChange: (next: JsonObject) => void;
}) {
  const set = (path: string[], next: string) => onChange(setPath(value, path, next));
  const billingType = detail.modality === "video"
    ? String(value.billingType || detail.billingType)
    : detail.billingType;
  if (billingType === "request" || billingType === "music_flat") {
    return <div className={styles.priceForm}><NumericInput label="每次请求" unit="积分 / 次" value={value.creditsPerRequest} onChange={(next) => set(["creditsPerRequest"], next)} /></div>;
  }
  if (billingType === "token") {
    const rateFields = [
      ["inputCreditsPerMillion", "输入"],
      ["outputCreditsPerMillion", "输出"],
      ["cachedInputCreditsPerMillion", "缓存读取"],
      ["cacheWriteCreditsPerMillion", "缓存写入"],
    ] as const;
    return (
      <div className={styles.priceForm}>
        <label className={styles.thresholdField}><strong>上下文分界</strong><div><input type="number" min={1} value={textValue(value.contextThresholdTokens ?? 272000)} onChange={(event) => set(["contextThresholdTokens"], event.target.value)} /><small>Token</small></div></label>
        <section><header><strong>普通上下文</strong><span>不超过分界值</span></header><div className={styles.priceFieldGrid}>{rateFields.map(([key, label]) => <NumericInput key={key} label={label} unit="积分 / 1M" value={getPath(value, ["standard", key])} onChange={(next) => set(["standard", key], next)} />)}</div></section>
        <section><header><strong>长上下文</strong><span>超过分界值</span></header><div className={styles.priceFieldGrid}>{rateFields.map(([key, label]) => <NumericInput key={key} label={label} unit="积分 / 1M" value={getPath(value, ["extended", key])} onChange={(next) => set(["extended", key], next)} />)}</div></section>
      </div>
    );
  }
  if (detail.modality === "image") {
    const prices = objectValue(value.creditsPerImageByResolution);
    const qualityResolutions = stringArray(capabilities.supportedResolutions).map(item => item.toLowerCase());
    const qualityFields = <div className={styles.priceFieldGrid}>{stringArray(capabilities.supportedQualities).flatMap(quality => (qualityResolutions.length ? qualityResolutions : ["2k"]).map(resolution => <NumericInput key={`${resolution}:${quality}`} label={`${resolution.toUpperCase()} + ${quality}`} unit="积分" value={getPath(value, ["creditsPerImageByResolutionQuality", resolution, quality])} onChange={next => set(["creditsPerImageByResolutionQuality", resolution, quality], next)} />))}</div>;
    if (billingType === "image_flat") {
      return <div className={styles.priceForm}>
        <NumericInput label="每次图片请求" unit="积分 / 次" value={value.creditsPerRequest} onChange={(next) => set(["creditsPerRequest"], next)} />{qualityFields}
        <details>
          <summary>操作与速度定价（可选）</summary>
          <p>任务后续操作仅开放已填写价格的操作与速度；留空表示未开通，不使用基础价格。0 表示明确免费。填写后保存为待发布并发布才会生效。</p>
          {imageTaskOperations.map(operation => <section key={operation}>
            <header><strong>{operation}</strong></header>
            <div className={styles.priceFieldGrid}>{imageTaskSpeeds.map(speed => <label key={speed} className={styles.numberField}>
              <strong>{speed}</strong>
              <div><input aria-label={`操作售价 ${operation} ${speed}`} inputMode="decimal" placeholder="未开通"
                value={typeof getPath(value, ["creditsPerOperation", operation, speed]) === "string"
                  ? getPath(value, ["creditsPerOperation", operation, speed]) as string : ""}
                onChange={event => onChange(imageOperationPriceDraftFor(value, operation, speed, event.target.value))} /><small>积分 / 次</small></div>
            </label>)}</div>
          </section>)}
        </details>
      </div>;
    }
    if (billingType === "image_count") {
      return <div className={styles.priceForm}><NumericInput label="每张图片" unit="积分 / 张" value={value.creditsPerImage} onChange={(next) => set(["creditsPerImage"], next)} />{qualityFields}</div>;
    }
    const supported = stringArray(capabilities.supportedResolutions).map((item) => item.toLowerCase());
    const effectiveSupported = supported.length ? supported : Object.keys(prices).length ? Object.keys(prices) : ["2k", "4k"];
    const resolutions = Array.from(new Set([...imageResolutionKeys, ...effectiveSupported, ...Object.keys(prices)]));
    return (
      <div className={styles.priceForm}>
        {!has8k(detail.capabilities) && <small>可提前填写并发布 8K 售价。仅在「模型能力」勾选并保存 8K 后才会开放该分辨率。</small>}
        <div className={styles.priceFieldGrid}>
          {stringArray(capabilities.supportedQualities).flatMap(quality => effectiveSupported.map(resolution => <NumericInput key={`${resolution}:${quality}`} label={`${resolution.toUpperCase()} + ${quality}`} unit="积分" value={getPath(value, ["creditsPerImageByResolutionQuality", resolution, quality])} onChange={next => set(["creditsPerImageByResolutionQuality", resolution, quality], next)} />))}
          {resolutions.map((resolution) => <NumericInput key={resolution} label={resolution.toUpperCase()} unit="积分 / 张" value={prices[resolution]} disabled={resolution !== "8k" && !effectiveSupported.includes(resolution)} onChange={(next) => set(["creditsPerImageByResolution", resolution], next)} />)}
        </div>
      </div>
    );
  }
  const resolutionPrices = objectValue(value.creditsByResolution);
  const durationPrices = objectValue(value.creditsByDuration);
  const referenceVideoPrices = objectValue(value.referenceVideoCreditsByResolution);
  const capabilityResolutions = normalizeCapabilityOptions(
    stringArray(capabilities.supportedResolutions),
    "resolution",
  );
  const capabilityDurations = normalizeCapabilityOptions(
    numberArray(capabilities.supportedDurations).map(String),
    "duration",
  );
  const durationRange = objectValue(capabilities.durationRange);
  const rangeMin = Number(durationRange.min);
  const rangeMax = Number(durationRange.max);
  const rangeStep = Math.max(1, Number(durationRange.step) || 1);
  const rangeCount = Number.isFinite(rangeMin) && Number.isFinite(rangeMax)
    ? Math.floor((rangeMax - rangeMin) / rangeStep) + 1
    : 0;
  const selectedRangeDurations = billingType === "video_duration"
    && rangeCount > 0
    && rangeCount <= 60
    ? Array.from({ length: rangeCount }, (_, index) => String(rangeMin + index * rangeStep))
    : [];
  // Pricing never grants a capability. Existing price keys are used only for
  // pre-capability legacy records; once server capabilities exist, they win.
  const effectiveVideoResolutions = capabilityResolutions.length
    ? capabilityResolutions
    : Object.keys(resolutionPrices).map((item) => item.toLowerCase());
  const effectiveDurations = capabilityDurations.length
    ? capabilityDurations
    : selectedRangeDurations.length ? selectedRangeDurations : Object.keys(durationPrices);
  return (
    <div className={styles.priceForm}>
      <label>
        <strong>视频计费方式</strong>
        <select
          aria-label="视频计费方式"
          value={billingType}
          onChange={(event) => onChange(videoPricingDraftForBillingType(
            value,
            event.target.value as VideoBillingType,
          ))}
        >
          {videoBillingTypeOptions.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        <small>修改只保存到待发布价格；发布前不会影响当前线上计费。</small>
      </label>
      <div className={styles.priceFieldGrid}>
        {billingType === "video_flat" && <NumericInput label="每条视频" unit="积分 / 条" value={value.creditsPerVideo} onChange={(next) => set(["creditsPerVideo"], next)} />}
        {billingType === "video_second" && <NumericInput label="每秒" unit="积分 / 秒" value={value.creditsPerSecond ?? value.credits} onChange={(next) => set(["creditsPerSecond"], next)} />}
        {billingType === "video_duration" && <NumericInput label="备用每秒价格" unit="积分 / 秒" value={value.creditsPerSecond} onChange={(next) => set(["creditsPerSecond"], next)} />}
        <NumericInput label="免费参考图" unit="张" value={value.includedReferenceImages} onChange={(next) => set(["includedReferenceImages"], next)} />
        <NumericInput label="额外参考图" unit="积分 / 张" value={value.creditsPerExtraReferenceImage} onChange={(next) => set(["creditsPerExtraReferenceImage"], next)} />
        <NumericInput label="参考视频" unit="积分 / 秒" value={value.creditsPerReferenceVideoSecond} onChange={(next) => set(["creditsPerReferenceVideoSecond"], next)} />
      </div>
      {billingType === "video_resolution_duration" && <section><header><strong>分辨率价格</strong><span>所填数值为每秒积分</span></header><div className={styles.priceFieldGrid}>{effectiveVideoResolutions.map((item) => <NumericInput key={item} label={item.toUpperCase()} unit="积分 / 秒" value={resolutionPrices[item]} onChange={(next) => set(["creditsByResolution", item], next)} />)}</div></section>}
      {billingType === "video_duration" && <section><header><strong>时长档位价格</strong><span>按完整视频计价</span></header><div className={styles.priceFieldGrid}>{effectiveDurations.map((item) => <NumericInput key={item} label={`${item} 秒`} unit="积分 / 条" value={durationPrices[item]} onChange={(next) => set(["creditsByDuration", item], next)} />)}</div></section>}
      {Object.keys(referenceVideoPrices).length > 0 && <section><header><strong>参考视频分辨率价格</strong><span>可选附加价格</span></header><div className={styles.priceFieldGrid}>{effectiveVideoResolutions.map((item) => <NumericInput key={item} label={item.toUpperCase()} unit="积分 / 秒" value={referenceVideoPrices[item]} onChange={(next) => set(["referenceVideoCreditsByResolution", item], next)} />)}</div></section>}
    </div>
  );
}

function CostEditor({ modality, value, onChange, capabilities = {} }: {
  capabilities?: JsonObject;
  modality: AiModelModality;
  value: JsonObject;
  onChange: (next: JsonObject) => void;
}) {
  const set = (path: string[], next: string) => onChange(setPath(value, path, next));
  if (modality === "audio") return <NumericInput label="音乐请求成本" unit="元 / 次" value={value.cnyPerRequest} onChange={next => set(["cnyPerRequest"], next)} />;
  if (modality === "chat") {
    return <div className={styles.costForm}><div className={styles.priceFieldGrid}>{[
      ["upstreamInputCnyPer1m", "输入"],
      ["upstreamOutputCnyPer1m", "输出"],
      ["upstreamCacheReadCnyPer1m", "缓存读取"],
      ["upstreamCacheWriteCnyPer1m", "缓存写入"],
    ].map(([key, label]) => <NumericInput key={key} label={label!} unit="元 / 1M" value={getPath(value, ["standard", key!])} onChange={(next) => set(["standard", key!], next)} />)}</div></div>;
  }
  if (modality === "image") {
    const currency = value.currency === "USD" ? "USD" : "CNY";
    const mapKey = currency === "USD" ? "amountPerImageByResolution" : "cnyPerImageByResolution";
    const prices = objectValue(value[mapKey]);
    const unit = currency === "USD" ? "$ / 张" : "¥ / 张";
    return <div className={styles.costForm}>
      <label><strong>成本币种</strong><select value={currency} onChange={(event) => onChange({ ...value, currency: event.target.value })}><option value="CNY">CNY</option><option value="USD">USD</option></select></label>
      <div className={styles.priceFieldGrid}>{imageResolutionKeys.map((item) => <NumericInput key={item} label={item.toUpperCase()} unit={unit} value={prices[item]} onChange={(next) => set([mapKey, item], next)} />)}</div>
      <div className={styles.priceFieldGrid}>{stringArray(capabilities.supportedQualities).flatMap(quality => stringArray(capabilities.supportedResolutions).map(resolution => <NumericInput key={`${resolution}:${quality}`} label={`${resolution.toUpperCase()} + ${quality}`} unit={unit} value={getPath(value, [`${mapKey}Quality`, resolution.toLowerCase(), quality])} onChange={next => set([`${mapKey}Quality`, resolution.toLowerCase(), quality], next)} />))}</div>
      {currency === "USD" && <div className={styles.protocolNotice}>USD 成本按原币种保存；系统不会按猜测汇率改写历史人民币成本。</div>}
    </div>;
  }
  const billingType = resolveVideoCostBillingType(value);
  const normalized = videoCostDraftForBillingType(value, billingType);
  const currency = normalized.currency === "USD" ? "USD" : "CNY";
  const currencyUnit = currency === "USD" ? "$" : "¥";
  return <div className={styles.costForm}>
    <div className={styles.formGrid}>
      <label><strong>成本币种</strong><select value={currency} onChange={(event) => onChange({ ...normalized, currency: event.target.value })}><option value="CNY">CNY</option><option value="USD">USD</option></select></label>
      <label><strong>成本计费方式</strong><select value={billingType} onChange={(event) => onChange(videoCostDraftForBillingType(value, event.target.value as "video_flat" | "video_second"))}><option value="video_flat">按条</option><option value="video_second">按秒</option></select></label>
    </div>
    <div className={styles.priceFieldGrid}>
      {billingType === "video_flat"
        ? <NumericInput label="每条视频成本" unit={`${currencyUnit} / 条`} value={normalized.amountPerVideo} onChange={(next) => onChange(setPath(normalized, ["amountPerVideo"], next))} />
        : <NumericInput label="每秒视频成本" unit={`${currencyUnit} / 秒`} value={normalized.amountPerSecond} onChange={(next) => onChange(setPath(normalized, ["amountPerSecond"], next))} />}
    </div>
  </div>;
}

export function ImageAdapterEditor({ routeId, upstreamModel, canonicalModelKey, value, supportsReferenceImages, onChange }: {
  routeId: string;
  upstreamModel: string;
  canonicalModelKey: string;
  value: RouteDraft;
  supportsReferenceImages: boolean;
  onChange: (next: RouteDraft) => void;
}) {
  const config = imageAdapterConfigFor(value.adapterKey, value.adapterConfig);
  const executionMode = imageRouteExecutionMode(value.executionMode);
  const executionConfig = objectValue(value.executionConfig);
  const taskProfile = executionConfig.profile === "USELG_IMAGE_TASK"
    || executionConfig.profile === "GENERIC_TASK"
    ? executionConfig.profile
    : "";
  const effectiveTaskConfig = imageTaskExecutionConfigFor(taskProfile, executionConfig,
    typeof config?.async === "boolean" ? config.async : undefined, [upstreamModel, canonicalModelKey]);
  const setConfig = (key: string, next: unknown) => {
    const nextConfig = { ...objectValue(config), [key]: next };
    if (next === undefined) delete nextConfig[key];
    onChange({ ...value, adapterConfig: nextConfig });
  };
  const setExecutionMode = (next: ImageRouteExecutionMode) => {
    onChange({
      ...value,
      executionMode: next,
      executionConfig: next === "TASK" ? value.executionConfig ?? {} : null,
    });
  };
  const setExecutionConfig = (key: string, next: unknown) => {
    const nextConfig = { ...executionConfig, [key]: next };
    if (key === "asyncParameterValue" && executionConfig.asyncParameterName == null
      && effectiveTaskConfig.asyncParameterName !== undefined) {
      nextConfig.asyncParameterName = effectiveTaskConfig.asyncParameterName;
    }
    if (next === undefined || next === "") delete nextConfig[key];
    onChange({ ...value, executionConfig: nextConfig });
  };
  const selectTaskProfile = (profile: "" | "USELG_IMAGE_TASK" | "GENERIC_TASK") => {
    if (!profile) {
      onChange({ ...value, executionConfig: {} });
      return;
    }
    const preserved: JsonObject = {};
    for (const key of ["submitEndpoint", "asyncParameterName", "asyncParameterValue"] as const) {
      if (executionConfig[key] !== undefined) preserved[key] = executionConfig[key];
    }
    onChange({
      ...value,
      executionConfig: imageTaskExecutionConfigFor(profile, preserved,
        typeof config?.async === "boolean" ? config.async : undefined, [upstreamModel, canonicalModelKey]),
    });
  };
  const setExactDimension = (resolution: string, aspectRatio: string, next: string) => {
    const exactDimensions = cloneObject(objectValue(config?.exactDimensions));
    const byResolution = cloneObject(objectValue(exactDimensions[resolution]));
    byResolution[aspectRatio] = next;
    exactDimensions[resolution] = byResolution;
    setConfig("exactDimensions", exactDimensions);
  };
  const imagesApiAdapter = value.adapterKey === "SEEDREAM_IMAGES_API"
    || value.adapterKey === "GROK_IMAGES_API"
    || value.adapterKey === "GENERIC_OPENAI_IMAGE";
  const referenceSerializer = String(config?.referenceSerializer ?? "");
  const requestParametersText = value.requestParametersDraft
    ?? (config?.requestParameters === undefined ? "" : formatJson(config.requestParameters));
  let requestParametersError = "";
  if (value.adapterKey === "GENERIC_OPENAI_IMAGE") {
    try {
      const prepared = imageAdapterConfigWithRequestParametersDraft(value.adapterKey, config, value.requestParametersDraft);
      if (prepared) validateAdapterConfigDraft(prepared, value.adapterKey);
      validateImageTaskOperationsDraft(value.adapterKey, executionMode, prepared, executionConfig);
    } catch (reason) {
      requestParametersError = reasonMessage(reason, "固定请求参数无效");
    }
  }
  const seedreamReferences = value.adapterKey === "SEEDREAM_IMAGES_API"
    || (value.adapterKey === "GENERIC_OPENAI_IMAGE" && /^seedream(?:[-_.\s]|$)/i.test(upstreamModel.trim()));
  return (
    <div className={styles.structuredForm}>
      <label>
        <strong>图片调用协议</strong>
        <select
          aria-label="图片调用协议"
          value={value.adapterKey}
          onChange={(event) => {
            const adapterKey = event.target.value;
            const compatibleReferenceAdapters = ["GENERIC_OPENAI_IMAGE", "SEEDREAM_IMAGES_API"];
            const preserveConfig = compatibleReferenceAdapters.includes(value.adapterKey)
              && compatibleReferenceAdapters.includes(adapterKey);
            onChange({
              ...value,
              adapterKey,
              requestParametersDraft: undefined,
              adapterConfig: imageAdapterConfigFor(adapterKey, preserveConfig ? value.adapterConfig : null),
            });
          }}
        >
          {imageAdapterOptions.map((option) => <option key={option.value || "legacy"} value={option.value}>{option.label}</option>)}
        </select>
        <small>协议只决定 endpoint、请求体、参考图和模型参数的序列化，不决定 HTTP 生命周期。</small>
      </label>
      <fieldset className={styles.executionProtocol}>
        <legend>执行方式</legend>
        <div>
          <label data-selected={executionMode === "INHERIT"}>
            <input type="radio" name={`image-execution-${routeId}`} checked={executionMode === "INHERIT"} onChange={() => setExecutionMode("INHERIT")} />
            <span><strong>继承协议默认</strong><small>完整沿用当前生产调用逻辑。</small></span>
          </label>
          <label data-selected={executionMode === "DIRECT"}>
            <input type="radio" name={`image-execution-${routeId}`} checked={executionMode === "DIRECT"} onChange={() => setExecutionMode("DIRECT")} />
            <span><strong>直返结果</strong><small>等待当前调用请求直接返回最终图片。</small></span>
          </label>
          <label data-selected={executionMode === "TASK"}>
            <input type="radio" name={`image-execution-${routeId}`} checked={executionMode === "TASK"} onChange={() => setExecutionMode("TASK")} />
            <span><strong>异步任务</strong><small>提交任务后获取 task_id，并由服务端轮询结果。</small></span>
          </label>
        </div>
        {executionMode === "TASK" && <div className={styles.taskExecutionFields}>
          <label><strong>任务协议</strong><select aria-label="任务协议" value={taskProfile} onChange={(event) => selectTaskProfile(event.target.value as "" | "USELG_IMAGE_TASK" | "GENERIC_TASK")}><option value="">请选择已确认的任务协议</option><option value="USELG_IMAGE_TASK">USELG Image Task</option><option value="GENERIC_TASK">Generic Task</option></select></label>
          {value.adapterKey !== "SEEDREAM_IMAGES_API" && <label><strong>Submit Endpoint</strong><input aria-label="Submit Endpoint" placeholder="例如 /v1/images/generations" value={String(executionConfig.submitEndpoint ?? "")} onChange={(event) => setExecutionConfig("submitEndpoint", event.target.value)} /></label>}
          {value.adapterKey === "SEEDREAM_IMAGES_API" && <div className={styles.protocolNotice}>Seedream TASK 提交端点由上面的生成/编辑接口决定；此字段不会覆盖真实生效端点。</div>}
          <label><strong>提交超时（毫秒）</strong><input aria-label="Submit Timeout" type="number" min={45000} max={90000} step={1000} value={String(executionConfig.submitTimeoutMs ?? 60000)} onChange={(event) => setExecutionConfig("submitTimeoutMs", Number(event.target.value))} /></label>
          <label><strong>Async 参数名（可选）</strong><input aria-label="Async Parameter Name" placeholder="例如 async" value={String(effectiveTaskConfig.asyncParameterName ?? "")} onChange={(event) => setExecutionConfig("asyncParameterName", event.target.value)} /></label>
          {Boolean(effectiveTaskConfig.asyncParameterName) && <label><strong>Async 参数值</strong><select aria-label="Async Parameter Value" value={String(effectiveTaskConfig.asyncParameterValue ?? true)} onChange={(event) => setExecutionConfig("asyncParameterValue", event.target.value === "true")}><option value="true">true</option><option value="false">false</option></select></label>}
          <div className={styles.protocolNotice}>当前调用协议必须有一个能快速返回 task_id 或 status_url 的真实提交接口；仅切换执行方式不会把长连接接口变成异步接口。</div>
          {(value.adapterKey === "GEMINI_NATIVE_IMAGE" || !value.adapterKey) && <div className={styles.protocolNotice}>如果该 USELG Banana 渠道的真实异步入口是 /v1/images/generations + async=true，请选择 Generic OpenAI Images 协议；不要继续使用阻塞的 Gemini generateContent 协议。</div>}
          <details className={styles.adapterAdvanced}>
            <summary>任务解析高级配置</summary>
            <div className={styles.formGrid}>
              <label><strong>Status Endpoint Template</strong><input aria-label="Status Endpoint Template" placeholder="/v1/images/tasks/{taskId}" value={String(executionConfig.statusEndpointTemplate ?? "")} onChange={(event) => setExecutionConfig("statusEndpointTemplate", event.target.value)} /></label>
              <label><strong>Result Endpoint Template</strong><input aria-label="Result Endpoint Template" placeholder="可选" value={String(executionConfig.resultEndpointTemplate ?? "")} onChange={(event) => setExecutionConfig("resultEndpointTemplate", event.target.value)} /></label>
              {(["taskIdPath", "statusPath", "pollAfterMsPath", "assetArrayPath", "signedUrlPath", "downloadUrlPath", "urlPath"] as const).map((key) => <label key={key}><strong>{key}</strong><input aria-label={key} value={String(executionConfig[key] ?? "")} onChange={(event) => setExecutionConfig(key, event.target.value)} /></label>)}
              {(["processingStatuses", "completedStatuses", "failedStatuses"] as const).map((key) => <label key={key}><strong>{key}</strong><input aria-label={key} value={Array.isArray(executionConfig[key]) ? executionConfig[key].join(", ") : ""} onChange={(event) => setExecutionConfig(key, event.target.value.split(",").map((item) => item.trim()).filter(Boolean))} /></label>)}
            </div>
          </details>
        </div>}
      </fieldset>
      {imagesApiAdapter && config && (<>
        <div className={styles.formGrid}>
          <label><strong>Resolution 参数</strong><select aria-label="Resolution 参数" value={String(config.resolutionParameter ?? "none")} onChange={(event) => setConfig("resolutionParameter", event.target.value)}><option value="none">不发送</option><option value="size">size</option><option value="resolution">resolution</option></select></label>
          <label><strong>Resolution 值</strong><select aria-label="Resolution 值" value={String(config.resolutionValueMode ?? "label")} onChange={(event) => setConfig("resolutionValueMode", event.target.value)}><option value="label">label（例如 2K）</option><option value="exact">exact（仅使用已配置映射）</option></select></label>
          <label><strong>Aspect Ratio</strong><select aria-label="Aspect Ratio 参数" value={String(config.aspectRatioParameter ?? "none")} onChange={(event) => setConfig("aspectRatioParameter", event.target.value)}><option value="none">不发送</option><option value="aspect_ratio">aspect_ratio</option></select></label>
          <label><strong>生成接口</strong><input aria-label="Generation Endpoint" value={String(config.generationEndpoint ?? "/v1/images/generations")} onChange={(event) => setConfig("generationEndpoint", event.target.value)} /></label>
          {(value.adapterKey === "SEEDREAM_IMAGES_API" || value.adapterKey === "GENERIC_OPENAI_IMAGE") && <label><strong>编辑接口（可选）</strong><input aria-label="Edit Endpoint" value={String(config.editEndpoint ?? (value.adapterKey === "SEEDREAM_IMAGES_API" ? "/v1/images/edits" : ""))} onChange={(event) => setConfig("editEndpoint", event.target.value)} /></label>}
          {(value.adapterKey === "GENERIC_OPENAI_IMAGE" || value.adapterKey === "SEEDREAM_IMAGES_API") && <>
            <label><strong>参考图格式</strong><select aria-label="参考图格式" value={referenceSerializer} onChange={(event) => setConfig("referenceSerializer", event.target.value || undefined)}><option value="">无</option><option value="json_image">单图 image</option><option value="json_images">多图 images</option><option value="object_image_url">对象数组 images[].image_url</option><option value="multipart_image_array">文件上传 image[]（multipart）</option></select></label>
            {referenceSerializer === "multipart_image_array" && <>
              <label><strong>参考图上限</strong><input type="number" min={1} max={10} aria-label="参考图上限" value={String(config.maxReferenceImages ?? "")} placeholder="未设置时最多 9 张" onChange={(event) => setConfig("maxReferenceImages", event.target.value ? Number(event.target.value) : undefined)} /></label>
              <label><strong>提示词字符上限</strong><input type="number" min={1} max={32000} aria-label="提示词字符上限" value={String(config.maxPromptCharacters ?? "")} placeholder="例如 8000" onChange={(event) => setConfig("maxPromptCharacters", event.target.value ? Number(event.target.value) : undefined)} /></label>
              <small>有参考图时上传真实文件，重复使用 image[]；无参考图仍发送 JSON。必须配置 TASK 以保存原任务回执。文件上传不使用 URL/Data URL 传输设置；不会自动迁移旧路由配置。</small>
            </>}
            {seedreamReferences && <label><strong>参考图传输方式</strong><select disabled={referenceSerializer === "multipart_image_array"} aria-label="参考图传输方式" value={String(config.referenceTransport ?? "public_https")} onChange={(event) => setConfig("referenceTransport", event.target.value)}><option value="public_https">公开 HTTPS 临时地址</option><option value="data_url">Data URL / Base64（渠道需支持）</option></select></label>}
            {value.adapterKey === "GENERIC_OPENAI_IMAGE" && !seedreamReferences && <label><strong>参考图传输方式</strong><select disabled={referenceSerializer === "multipart_image_array"} aria-label="参考图传输方式" value={String(config.referenceTransport ?? "")} onChange={(event) => setConfig("referenceTransport", event.target.value || undefined)}><option value="">跟随协议默认（未设置）</option><option value="public_https">公开 HTTPS 地址</option><option value="data_url">Data URL / Base64（显式启用）</option></select></label>}
            {(value.adapterKey === "GENERIC_OPENAI_IMAGE" || value.adapterKey === "SEEDREAM_IMAGES_API" && referenceSerializer === "multipart_image_array") && <>
              <label><strong>参考图请求数量 n</strong><select aria-label="参考图请求数量 n" value={String(config.referenceRequestCount ?? "")} onChange={(event) => setConfig("referenceRequestCount", event.target.value === "1" ? 1 : undefined)}><option value="">跟随协议默认（未设置）</option><option value="1">1（客户端需选择 1 组）</option></select></label>
              <label><strong>参考图返回格式 response_format</strong><select aria-label="参考图返回格式 response_format" value={String(config.referenceResponseFormat ?? "")} onChange={(event) => setConfig("referenceResponseFormat", event.target.value || undefined)}><option value="">跟随协议默认（未设置）</option><option value="url">url</option><option value="b64_json">b64_json</option></select></label>
            </>}
          </>}
        </div>
        {(value.adapterKey === "GENERIC_OPENAI_IMAGE" || value.adapterKey === "SEEDREAM_IMAGES_API" && referenceSerializer === "multipart_image_array") && <>
          <label className={styles.inlineCheck}>
            <input type="checkbox" aria-label="按原请求编号生成 Idempotency-Key"
              checked={config.idempotencyHeader === "Idempotency-Key"}
              onChange={(event) => setConfig("idempotencyHeader", event.target.checked ? "Idempotency-Key" : undefined)} />
            按原请求编号生成 Idempotency-Key
          </label>
        </>}
        {value.adapterKey === "GENERIC_OPENAI_IMAGE" && <>
          <label className={styles.jsonEditor}>
            <strong>固定请求参数</strong>
            <textarea aria-label="固定请求参数" aria-invalid={Boolean(requestParametersError)} rows={5}
              placeholder={referenceSerializer === "multipart_image_array" ? '{"n":1,"response_format":"url"}' : '{"operation":"imagine","speed":"fast","n":1}'}
              value={requestParametersText}
              onChange={(event) => onChange({ ...value, requestParametersDraft: event.target.value })} />
            <small>仅此 Generic 路由生效，文生图与参考图请求共用。V8.2 示例：{"{\"operation\":\"imagine\",\"speed\":\"fast\",\"n\":1}"}。只允许字符串、数字和布尔值；尺寸、质量及图片等协议字段不可覆盖。空白或 {"{}"} 清除配置；固定 n 必须与客户端请求数量一致。</small>
            {requestParametersError && <span role="alert">{requestParametersError}</span>}
          </label>

          <label className={styles.inlineCheck}>
            <input type="checkbox" aria-label="保留任务与按钮信息（供后续操作使用）"
              checked={config.preserveTaskMetadata === true}
              onChange={(event) => setConfig("preserveTaskMetadata", event.target.checked ? true : undefined)} />
            保留任务与按钮信息（供后续操作使用）
          </label>
          <small>仅保留信息，不触发额外操作或计费。</small>
          {referenceSerializer !== "multipart_image_array" && (executionMode === "TASK" && taskProfile === "GENERIC_TASK" || config.enableTaskOperations === true) && <>
            <label className={styles.inlineCheck}>
              <input type="checkbox" aria-label="开放任务后续操作接口"
                checked={config.enableTaskOperations === true}
                onChange={(event) => setConfig("enableTaskOperations", event.target.checked ? true : undefined)} />
              开放任务后续操作接口
            </label>
            <small>需配置 Generic Task、保留任务信息、Idempotency-Key，以及固定 operation=imagine、speed 和 n=1。开放接口不会自动执行操作；用户调用时按已发布的操作与速度价格计费。</small>
          </>}
        </>}
        {(value.adapterKey === "GENERIC_OPENAI_IMAGE" || value.adapterKey === "SEEDREAM_IMAGES_API") && supportsReferenceImages && !referenceSerializer && <div className={styles.inlineProtocolWarning}>该 Route 支持参考图，但尚未确认参考图序列化字段。</div>}
        {seedreamReferences && <div className={styles.protocolNotice}>Seedream 参考图由服务端读取并校验后按此设置发送。公开地址在本服务器可访问，不代表上游安全策略允许；选择 Data URL 前需确认渠道支持。失败后不会自动切换格式重新生成。</div>}
        {value.adapterKey === "GENERIC_OPENAI_IMAGE" && <div className={styles.protocolNotice}>“参考图请求数量”和“参考图返回格式”仅在请求含参考图时生效；固定请求参数会同时用于文生图和参考图请求。Data URL 仅在渠道文档确认支持时启用；未设置时保留现有传输方式。配置 n=1 时客户端需选择 1 组，不会自动改写请求数量。</div>}
        {config.resolutionValueMode === "exact" && <details><summary>配置 exact dimension mapping</summary><p>只会发送这里明确填写的像素值；未配置的分辨率与比例组合会停止请求，不会猜测尺寸。</p><div className={styles.formGrid}>{imageSizes.flatMap((resolution) => ["1:1", "16:9", "9:16", "3:2", "2:3", "4:3", "3:4"].map((aspectRatio) => <label key={`${resolution}:${aspectRatio}`}><strong>{resolution} · {aspectRatio}</strong><input aria-label={`${resolution} ${aspectRatio} exact dimension`} placeholder="例如 1672x941" value={String(objectValue(objectValue(config.exactDimensions)[resolution])[aspectRatio] ?? "")} onChange={(event) => setExactDimension(resolution, aspectRatio, event.target.value)} /></label>))}</div></details>}
        <details className={styles.adapterAdvanced}><summary>协议高级 JSON（只读）</summary><pre>{formatJson(config)}</pre></details>
      </>)}
      {executionMode === "TASK" && <details className={styles.adapterAdvanced}><summary>执行配置 JSON（只读）</summary><pre>{formatJson(executionConfig)}</pre></details>}
    </div>
  );
}

export function VideoAdapterEditor({ value, onChange }: {
  value: RouteDraft;
  onChange: (next: RouteDraft) => void;
}) {
  const isGeneric = value.adapterKey === "GENERIC_ASYNC_VIDEO";
  const isMikoto = value.adapterKey === "MIKOTO_VIDEO";
  const isStructured = isGeneric || isMikoto;
  const config = videoAdapterConfigFor(value.adapterKey, value.adapterConfig) ?? objectValue(value.adapterConfig);
  const usesResultUrl = isMikoto || config.contentUrlPath !== undefined;
  const setConfig = (key: string, next: unknown) => onChange({
    ...value,
    adapterConfig: { ...config, [key]: next },
  });
  return (
    <div className={styles.structuredForm}>
      <label>
        <strong>视频调用适配器</strong>
        <select
          aria-label="视频调用适配器"
          value={value.adapterKey}
          onChange={(event) => {
            const adapterKey = event.target.value;
            onChange({
              ...value,
              adapterKey,
              adapterConfig: videoAdapterConfigFor(adapterKey, null),
            });
          }}
        >
          {videoAdapterOptions.map(([key, label]) => <option key={key || "legacy"} value={key}>{label}</option>)}
        </select>
        <small>适配器必须由 Route 显式指定；不会根据模型名称自动绑定。</small>
      </label>
      {isMikoto && <div className={styles.protocolNotice}>已预填 Mikoto 视频分组协议。渠道地址填 https://api.mikoto.vip，模型名使用渠道模型列表中的完整 ID。完成后读取结果直链，不需要配置 /content 下载接口。</div>}
      {isStructured && <>
        <button type="button" className={styles.ghost} aria-label="恢复视频协议默认配置" onClick={() => onChange({ ...value, adapterConfig: videoAdapterConfigFor(value.adapterKey, null) })}>恢复默认协议配置</button>
        <div className={styles.formGrid}>
          <label><strong>Submit Endpoint</strong><input aria-label="Video Submit Endpoint" value={String(config.submitEndpoint ?? "")} onChange={(event) => setConfig("submitEndpoint", event.target.value)} /></label>
          <label><strong>Status Endpoint Template</strong><input aria-label="Video Status Endpoint Template" value={String(config.statusEndpointTemplate ?? "")} onChange={(event) => setConfig("statusEndpointTemplate", event.target.value)} /></label>
          {isGeneric && <label><strong>视频下载方式</strong><select aria-label="视频下载方式" value={usesResultUrl ? "result_url" : "content_endpoint"} onChange={(event) => {
            const next = { ...config };
            if (event.target.value === "result_url") next.contentUrlPath = "data.result.video_url";
            else delete next.contentUrlPath;
            onChange({ ...value, adapterConfig: next });
          }}><option value="content_endpoint">通过 Content Endpoint 下载</option><option value="result_url">读取查询结果中的视频直链</option></select></label>}
          {usesResultUrl
            ? <label><strong>视频结果 URL 路径</strong><input aria-label="视频结果 URL 路径" value={String(config.contentUrlPath ?? "")} placeholder="data.result.video_url" onChange={(event) => setConfig("contentUrlPath", event.target.value)} /></label>
            : <label><strong>Content Endpoint Template</strong><input aria-label="Video Content Endpoint Template" value={String(config.contentEndpointTemplate ?? "")} onChange={(event) => setConfig("contentEndpointTemplate", event.target.value)} /></label>}
          <label><strong>Model Parameter</strong><input value={String(config.modelParameter ?? "model")} onChange={(event) => setConfig("modelParameter", event.target.value)} /></label>
          <label><strong>Prompt Parameter</strong><input value={String(config.promptParameter ?? "prompt")} onChange={(event) => setConfig("promptParameter", event.target.value)} /></label>
          <label><strong>Duration Parameter</strong><select value={String(config.durationParameter ?? "seconds")} onChange={(event) => setConfig("durationParameter", event.target.value)}><option value="none">不发送</option><option value="seconds">seconds</option><option value="duration">duration</option></select></label>
          <label><strong>Resolution Parameter</strong><select value={String(config.resolutionParameter ?? "none")} onChange={(event) => setConfig("resolutionParameter", event.target.value)}><option value="none">不发送</option><option value="size">size</option><option value="resolution">resolution</option></select></label>
          <label><strong>Aspect Ratio Parameter</strong><select value={String(config.aspectRatioParameter ?? "none")} onChange={(event) => setConfig("aspectRatioParameter", event.target.value)}><option value="none">不发送</option><option value="aspect_ratio">aspect_ratio</option><option value="ratio">ratio</option></select></label>
          <label><strong>Reference Images Parameter</strong><input value={String(config.referenceImagesParameter ?? "")} onChange={(event) => setConfig("referenceImagesParameter", event.target.value)} placeholder="未配置时带图 Route 不可用" /></label>
          <label><strong>Reference Videos Parameter</strong><input value={String(config.referenceVideosParameter ?? "")} onChange={(event) => setConfig("referenceVideosParameter", event.target.value)} placeholder="未配置时带视频 Route 不可用" /></label>
          <label><strong>Reference Audios Parameter</strong><input value={String(config.referenceAudiosParameter ?? "")} onChange={(event) => setConfig("referenceAudiosParameter", event.target.value)} placeholder="未配置时带音频 Route 不可用" /></label>
          <label><strong>Task ID Path</strong><input value={String(config.taskIdPath ?? "id")} onChange={(event) => setConfig("taskIdPath", event.target.value)} /></label>
          <label><strong>Status Path</strong><input value={String(config.statusPath ?? "status")} onChange={(event) => setConfig("statusPath", event.target.value)} /></label>
          {!isMikoto && <label><strong>Video Available Path</strong><input value={String(config.videoAvailablePath ?? "video_available")} onChange={(event) => setConfig("videoAvailablePath", event.target.value)} /></label>}
          {!isMikoto && <label><strong>Asset State Path</strong><input value={String(config.assetStatePath ?? "asset_state")} onChange={(event) => setConfig("assetStatePath", event.target.value)} /></label>}
          <label><strong>Poll After Path</strong><input value={String(config.pollAfterMsPath ?? "poll_after_ms")} onChange={(event) => setConfig("pollAfterMsPath", event.target.value)} /></label>
          <label><strong>Idempotency Header</strong><input value={String(config.idempotencyHeader ?? "Idempotency-Key")} onChange={(event) => setConfig("idempotencyHeader", event.target.value)} /></label>
          <label><strong>Processing Statuses</strong><input value={stringArray(config.processingStatuses).join(", ")} onChange={(event) => setConfig("processingStatuses", event.target.value.split(",").map((item) => item.trim()).filter(Boolean))} /></label>
          <label><strong>Completed Statuses</strong><input value={stringArray(config.completedStatuses).join(", ")} onChange={(event) => setConfig("completedStatuses", event.target.value.split(",").map((item) => item.trim()).filter(Boolean))} /></label>
          <label><strong>Failed Statuses</strong><input value={stringArray(config.failedStatuses).join(", ")} onChange={(event) => setConfig("failedStatuses", event.target.value.split(",").map((item) => item.trim()).filter(Boolean))} /></label>
          <label><strong>生成音频参数</strong><input aria-label="生成音频参数" value={String(config.generateAudioParameter ?? "")} placeholder="例如 generate_audio；未配置时不发送" onChange={(event) => setConfig("generateAudioParameter", event.target.value)} /></label>
          <label><strong>默认生成声音</strong><select aria-label="默认生成声音" disabled={!config.generateAudioParameter} value={typeof config.defaultGenerateAudio === "boolean" ? String(config.defaultGenerateAudio) : ""} onChange={(event) => {
            const next = { ...config };
            if (event.target.value === "") delete next.defaultGenerateAudio;
            else next.defaultGenerateAudio = event.target.value === "true";
            onChange({ ...value, adapterConfig: next });
          }}><option value="">跟随上游默认</option><option value="true">生成带声音的视频</option><option value="false">不生成声音</option></select></label>
        </div>
        <div className={styles.protocolNotice}>参考图片、视频和音频按数组发送，数量由模型能力设置限制。声音开关与参考音频是独立设置。{usesResultUrl && "结果直链下载不携带渠道密钥；链接失效时重新查询原任务。"}</div>
        {!isMikoto && <div className={styles.switchGrid}>
          <SwitchField label="等待 Video Available" hint="completed 后仍等待素材可下载" checked={config.requiresVideoAvailable !== false} onChange={(next) => setConfig("requiresVideoAvailable", next)} />
        </div>}
        <details className={styles.adapterAdvanced}><summary>视频协议 JSON（只读）</summary><pre>{formatJson(config)}</pre></details>
      </>}
      {value.adapterKey && !isStructured && <div className={styles.protocolNotice}>Legacy 适配器使用服务端固定协议与端点；此处不显示可编辑的伪配置，实际生效值由服务端适配器决定。</div>}
    </div>
  );
}

const canvasLayerModes = [
  { id: "split", label: "图层拆分", hint: "输出底图与可移动的透明图层" },
  { id: "edit", label: "交互编辑", hint: "支持整图和单层的点选、框选编辑" },
] as const;

const imageAnalysisReasons = {
  DISABLED_MODEL: "模型未启用",
  UNPUBLISHED_MODEL: "模型未发布",
  NO_ACTIVE_ROUTE: "没有可用渠道路由",
  NO_VISION_CAPABILITY: "可用路由未标记支持图片输入",
};

const layerTasksPath = "/v1/admin/ai-models/layer-tasks";

function CanvasLayerTaskCards({ request, onError, onNotice }: Pick<Props, "request" | "onError" | "onNotice">) {
  const [settings, setSettings] = useState<AdminLayerTasks>();
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    void request<AdminLayerTasks>(layerTasksPath).then((result) => {
      if (active) setSettings(result);
    }, (reason) => {
      if (active) setError(reasonMessage(reason, "无法读取图层任务配置"));
    });
    return () => { active = false; };
  }, [request]);

  if (!settings) return <p className={error ? styles.inlineWarning : styles.protocolNotice}>{error || "正在读取图层任务配置…"}</p>;
  const refresh = async () => setSettings(await request<AdminLayerTasks>(layerTasksPath));
  return canvasLayerModes.map((task) => <CanvasLayerTaskCard key={task.id}
    task={task} settings={settings} request={request} onError={onError} onNotice={onNotice} refresh={refresh} />);
}

function CanvasLayerTaskCard({ task, settings, request, onError, onNotice, refresh }: {
  task: typeof canvasLayerModes[number];
  settings: AdminLayerTasks;
  request: AdminRequest;
  onError: Props["onError"];
  onNotice: Props["onNotice"];
  refresh: () => Promise<void>;
}) {
  const mode: LayerTaskMode = task.id;
  const current = settings.items[mode];
  const [selectedModelKey, setSelectedModelKey] = useState<string>();
  const [selectedRouteId, setSelectedRouteId] = useState("");
  const [drafts, setDrafts] = useState<Record<string, Partial<LayerTaskRouteConfig>>>({});
  const [saving, setSaving] = useState(false);
  const modelKey = selectedModelKey ?? current.modelKey ?? "";
  const model = settings.models.find(entry => entry.canonicalModelKey === modelKey);
  const routes = model?.routes ?? [];
  const route = routes.find(entry => entry.id === selectedRouteId)
    ?? routes.find(entry => entry.id === current.currentRoute?.id)
    ?? routes.find(entry => entry.id === model?.defaultRouteId)
    ?? routes[0];
  const saved = route?.configs[mode];
  const config = (route && drafts[route.id]) ?? saved ?? {};
  const perImage = mode === "split" && config.creditsPerOutputImage !== undefined;
  const adapter = textValue(config.adapter) || (route?.channel?.kind === "VOLCENGINE_ARK" ? "volcengine-ark" : "canvas-json");
  const ark = adapter === "volcengine-ark";
  const gemini = adapter === "gemini-native";
  const endpoint = gemini ? `/v1beta/models/${encodeURIComponent(route?.upstreamModelId ?? "")}:generateContent`
    : config.endpoint === undefined && ark ? "/images/generations" : textValue(config.endpoint);
  const maxMegapixels = config.maxMegapixels ?? (ark && mode === "split" ? 64 : 16);
  const maxLayers = config.maxLayers ?? (ark ? 32 : 24);
  const change = <K extends keyof LayerTaskRouteConfig>(key: K, value: LayerTaskRouteConfig[K]) => {
    if (route) setDrafts(previous => ({ ...previous, [route.id]: { ...config, [key]: value } }));
  };
  const save = async (remove = false) => {
    if (!route) return;
    setSaving(true);
    try {
      const unit = config.creditsPerOutputImage?.trim();
      if (!remove && perImage && !/^\d{1,8}(?:\.\d{1,6})?$/.test(unit ?? "")) {
        throw new Error("请填写每层积分，最多支持 8 位整数和 6 位小数");
      }
      const payload = {
        enabled: config.enabled === true, endpoint, adapter,
        ...(gemini ? { imageSize: config.imageSize ?? "2K" } : {}),
        ...(perImage ? { creditsPerOutputImage: unit }
          : { creditsPerRequest: textValue(config.creditsPerRequest) }),
        maxMegapixels, maxLayers: mode === "split" ? maxLayers : 1,
      };
      await request(`${layerTasksPath}/${mode}`, {
        method: "PUT", body: JSON.stringify({ modelKey, routeId: route.id, config: remove ? null : payload }),
      });
      onNotice(remove ? `已移除${task.label}的渠道配置` : `${task.label}配置已保存`);
      await refresh();
      setDrafts(previous => {
        const next = { ...previous };
        delete next[route.id];
        return next;
      });
    } catch (error) { onError(reasonMessage(error, `无法更新${task.label}配置`)); }
    finally { setSaving(false); }
  };
  const routeAvailable = (entry: NonNullable<typeof route>) => entry.enabled && entry.upstreamAvailable && entry.channel.status === "ACTIVE";
  const currentRoute = current.currentRoute;
  const currentRouteLabel = currentRoute
    ? `${currentRoute.channelName} · ${currentRoute.upstreamModelId} · ${currentRoute.creditsPerOutputImage !== undefined
      ? `${Number(currentRoute.creditsPerOutputImage)} 积分 / 层（含底图）` : `${Number(currentRoute.creditsPerRequest)} 积分 / 次`}`
    : "无可用调用路由";
  return <section className={styles.editorCard} aria-label={task.label} aria-busy={saving}>
    <header><div><h4>{task.label}</h4></div>
      <div>
        {saved && <button type="button" className={styles.ghost} disabled={saving} onClick={() => void save(true)}>移除该配置</button>}
        <button type="button" disabled={saving || !route || (config.enabled === true && !routeAvailable(route))} onClick={() => void save()}>{saving ? "正在保存…" : "保存任务配置"}</button>
      </div>
    </header>
    <p className={styles.taskModelHint}>{task.hint}</p>
    <div className={styles.formGrid}>
      <label><strong>任务模型</strong><select aria-label={`${task.label}任务模型`} value={modelKey} disabled={saving} onChange={event => { setSelectedModelKey(event.target.value); setSelectedRouteId(""); }}>
        <option value="">请选择图片模型</option>
        {modelKey && !model && <option value={modelKey}>{current.modelName ?? modelKey}（当前不可用）</option>}
        {settings.models.map(entry => <option key={entry.canonicalModelKey} value={entry.canonicalModelKey}>{entry.displayName} · {entry.canonicalModelKey}</option>)}
      </select></label>
      {route && <label><strong>渠道与上游模型</strong><select value={route.id} disabled={saving} onChange={event => setSelectedRouteId(event.target.value)}>
        {routes.map(entry => <option key={entry.id} value={entry.id}>{entry.channel.name} · {entry.upstreamModelId}{routeAvailable(entry) ? "" : "（路由不可用）"}</option>)}
      </select></label>}
      <label><strong>当前调用路由</strong><input value={currentRouteLabel} disabled /></label>
    </div>
    {!settings.models.length && <p className={styles.inlineWarning}>请先发布并启用一个已配置渠道路由的图片模型。</p>}
    {route && <fieldset className={styles.layerTaskFields} disabled={saving}>
      <div className={styles.formGrid}>
        <label><strong>请求路径</strong><input value={endpoint} disabled={gemini} placeholder="/path/to/operation" onChange={event => change("endpoint", event.target.value)} /></label>
        <label><strong>适配器</strong><select value={adapter} onChange={event => change("adapter", event.target.value)}>
          <option value="canvas-json">画布 JSON · 归一化选区</option><option value="pixel-json">像素 JSON · 像素选区</option>
          <option value="volcengine-ark">火山方舟 · Seedream</option>
          <option value="gemini-native">Gemini Native · Banana3</option>
          {mode === "edit" && <option value="images-api-edit">Images API · 提示词引导</option>}
        </select></label>
        {gemini && <label><strong>输出清晰度</strong><select value={config.imageSize ?? "2K"} onChange={event => change("imageSize", event.target.value as LayerTaskRouteConfig["imageSize"])}>
          {imageSizes.map(value => <option key={value} value={value}>{value}</option>)}
        </select><small>8K 需渠道开通。拆分时底图与全部图层合计计算像素。{config.imageSize === "8K" && " 单张 8192 × 4608 约占 38 百万像素，请核对下方上限。"}</small></label>}
        {mode === "split" && <label><strong>计费方式</strong><select value={perImage ? "image" : "request"}
          onChange={event => change("creditsPerOutputImage", event.target.value === "image" ? (saved?.creditsPerOutputImage ?? "20") : undefined)}>
          <option value="request">按次</option><option value="image">按交付层数（含底图）</option>
        </select></label>}
        {perImage
          ? <label className={styles.numberField}><strong>每层积分（含底图）</strong><div>
              <input inputMode="decimal" placeholder="填写每层单价" value={config.creditsPerOutputImage ?? ""}
                onChange={event => change("creditsPerOutputImage", event.target.value)} /><small>积分 / 层</small>
            </div></label>
          : <NumericInput label="每次运行积分" unit="积分 / 次" value={config.creditsPerRequest} onChange={value => change("creditsPerRequest", value)} />}
        <label><strong>输出总像素上限（百万）</strong><input type="number" min={1} max={gemini ? 512 : 64} value={maxMegapixels || ""} onChange={event => change("maxMegapixels", Number(event.target.value))} /></label>
        {mode === "split" && <label><strong>图层上限（不含底图）</strong><input type="number" min={1} max={64} value={maxLayers || ""} onChange={event => change("maxLayers", Number(event.target.value))} /></label>}
        <SwitchField label="为此任务启用该渠道" hint="保存后优先使用所选模型及渠道" checked={config.enabled === true} onChange={next => change("enabled", next)} />
      </div>
    </fieldset>}
  </section>;
}

function syncMenuPosition(top: number, bottom: number, viewport: number) {
  // Allow for the gap at the trigger and a margin against the viewport edge.
  const above = top - 16;
  const below = viewport - bottom - 16;
  const openAbove = below < 320 && above > below;
  return { openAbove, height: Math.max(0, Math.min(380, openAbove ? above : below)) };
}

function SyncMenu({ providers, busy, sync }: {
  providers: AdminProvider[];
  busy: boolean;
  sync: (provider?: AdminProvider) => Promise<void>;
}) {
  const menu = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const element = menu.current;
    if (!open || !element) return;
    const position = () => {
      const { top, bottom } = element.getBoundingClientRect();
      if (bottom <= 0 || top >= window.innerHeight) {
        element.open = false;
        return;
      }
      const { openAbove, height } = syncMenuPosition(top, bottom, window.innerHeight);
      element.dataset.above = String(openAbove);
      element.style.setProperty("--channel-menu-height", height + "px");
    };
    const dismiss = (event: Event) => {
      if (event.target instanceof Node && !element.contains(event.target)) element.open = false;
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        element.open = false;
        element.querySelector("summary")?.focus();
      }
    };
    position();
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    document.addEventListener("keydown", escape);
    return () => {
      delete element.dataset.above;
      element.style.removeProperty("--channel-menu-height");
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  const choose = (provider?: AdminProvider) => {
    if (menu.current) menu.current.open = false;
    void sync(provider);
  };
  return <div className={styles.syncMenu}>
    <button type="button" disabled={busy} onClick={() => choose()}>{busy ? "正在同步…" : "同步上游模型"}</button>
    <details ref={menu} onToggle={event => setOpen(event.currentTarget.open)}>
      <summary aria-label="选择同步渠道">▾</summary>
      <div role="group" aria-label="同步渠道">
        <button type="button" disabled={busy} onClick={() => choose()}>全部同步</button>
        {providers.map(provider => <button key={provider.id} type="button" disabled={busy} onClick={() => choose(provider)}>{provider.name}</button>)}
      </div>
    </details>
  </div>;
}

function matchesModelSearch(model: AdminAiModelSummary | ArchivedModel, query: string) {
  const term = query.trim().toLowerCase();
  return !term || [model.displayName, model.canonicalModelKey, ...model.routes.flatMap(route => [route.channel?.name ?? "", route.upstreamModelId])]
    .some(value => value.toLowerCase().includes(term));
}

function ArchivedModelTable({ request, query, busy, restore }: {
  request: AdminRequest;
  query: string;
  busy: boolean;
  restore: (model: ArchivedModel) => void;
}) {
  const [items, setItems] = useState<ArchivedModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    request<{ items: ArchivedModel[] }>("/v1/admin/ai-models/?status=ARCHIVED", { signal: controller.signal })
      .then(page => {
        if (!controller.signal.aborted) setItems(page.items.filter(model => model.status === "ARCHIVED"));
      })
      .catch(reason => {
        if (!controller.signal.aborted) setError(reasonMessage(reason, "已删除模型读取失败"));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [request, retry]);
  if (loading) return <p className={styles.empty} role="status">正在读取已删除的模型…</p>;
  if (error) return <p className={styles.error} role="alert">{error} <button type="button" onClick={() => {
    setError(""); setLoading(true); setRetry(value => value + 1);
  }}>重试</button></p>;
  const matches = items.filter(model => matchesModelSearch(model, query));
  return <section className={styles.modelTablePanel} aria-label="已删除模型">
    <p className={styles.archivedHint}>已删除的模型不对用户展示，也无法调用。恢复后需在「编辑」中重新启用并发布。</p>
    {matches.length ? <table className={`${styles.modelTable} ${styles.archivedTable}`}>
      <thead><tr><th>模型</th><th>保留的渠道</th><th>价格版本</th><th>最后更新</th><th>操作</th></tr></thead>
      <tbody>{matches.map(model => <tr key={model.id}>
        <td><strong>{model.displayName}</strong><small>{modalityLabel[model.modality]} · {model.canonicalModelKey}</small></td>
        <td>{model.routes.length} 个渠道</td><td>{model.priceVersion ? `V${model.priceVersion}` : "未发布"}</td>
        <td>{formatDateTime(model.updatedAt)}</td>
        <td><button type="button" disabled={busy} aria-label={`恢复 ${model.displayName}`} onClick={() => restore(model)}>恢复</button></td>
      </tr>)}</tbody>
    </table> : <p className={styles.empty}>{items.length ? "没有匹配的已删除模型" : "暂无已删除模型"}</p>}
  </section>;
}

export function AiModelCenter({ request, providers, onError, onNotice }: Props) {
  const [supported, setSupported] = useState(true);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<CenterView>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [query, setQuery] = useState("");
  const [models, setModels] = useState<AdminAiModelSummary[]>([]);
  const [unmapped, setUnmapped] = useState<AiUpstreamDiscovery[]>([]);
  const [usageBindings, setUsageBindings] = useState<AdminAiUsageModelBindings>({
    items: [],
    candidates: { IMAGE_ANALYSIS: [], CANVAS_TEXT: [], WEB_SEARCH: [] },
  });
  const [usageDrafts, setUsageDrafts] = useState<Record<AiUsageModelKey, string>>({
    IMAGE_ANALYSIS: "",
    CANVAS_TEXT: "",
    WEB_SEARCH: "",
  });
  const [searchBilling, setSearchBilling] = useState<"fixed" | "token">("fixed");
  const [usageFixedCreditDrafts, setUsageFixedCreditDrafts] = useState<Record<AiUsageModelKey, string>>({
    IMAGE_ANALYSIS: "1",
    CANVAS_TEXT: "1",
    WEB_SEARCH: "0",
  });
  const [selectedKey, setSelectedKey] = useState("");
  const [detail, setDetail] = useState<AdminAiModelDetail | null>(null);
  const [basic, setBasic] = useState<BasicDraft>(emptyBasic);
  const [capabilities, setCapabilities] = useState<JsonObject>({});
  const [pricing, setPricing] = useState<JsonObject>({});
  const [pricingMode, setPricingMode] = useState<"MANUAL" | "MARKUP">("MANUAL");
  const [markupMultiplier, setMarkupMultiplier] = useState("1.32");
  const [routeDrafts, setRouteDrafts] = useState<Record<string, RouteDraft>>({});
  const [baseline, setBaseline] = useState<DraftBundle | null>(null);
  const [mappingTargets, setMappingTargets] = useState<Record<string, string>>({});
  const [createDrafts, setCreateDrafts] = useState<Record<string, CreateDraft>>({});
  const [expandedCreate, setExpandedCreate] = useState("");
  const [newAlias, setNewAlias] = useState("");
  const [syncResult, setSyncResult] = useState<SyncResult | null>(null);
  const [showChanges, setShowChanges] = useState(false);
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null);
  const [remapRoute, setRemapRoute] = useState<AiModelRoute | null>(null);
  const [remapTarget, setRemapTarget] = useState("");
  const [remapQuery, setRemapQuery] = useState("");
  const [pendingNavigation, setPendingNavigation] = useState<{ label: string; action: () => void } | null>(null);

  const currentBundle = useMemo<DraftBundle>(() => ({
    basic,
    capabilities,
    pricing,
    pricingMode,
    markupMultiplier,
    routes: routeDrafts,
  }), [basic, capabilities, pricing, pricingMode, markupMultiplier, routeDrafts]);
  const dirty = Boolean(detail && baseline && bundleSignature(currentBundle) !== bundleSignature(baseline));

  useEffect(() => {
    const listener = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", listener);
    return () => window.removeEventListener("beforeunload", listener);
  }, [dirty]);

  const applyDetail = useCallback((next: AdminAiModelDetail) => {
    const nextBasic = {
      displayName: next.displayName,
      enabled: next.enabled,
      visible: next.visible,
      sortOrder: String(next.sortOrder),
      status: next.status,
      routingMode: next.routingMode,
      defaultRouteId: next.defaultRouteId ?? "",
    } satisfies BasicDraft;
    const nextCapabilities = cloneObject(next.capabilities);
    const nextPricing = priceDraftFor(next);
    const nextRoutes = routeDraftsFor(next.routes);
    const nextMode = next.pricing?.pricingMode ?? "MANUAL";
    const nextMarkup = String(next.pricing?.markupMultiplier ?? "1.32");
    setDetail(next);
    setBasic(nextBasic);
    setCapabilities(nextCapabilities);
    setPricing(nextPricing);
    setPricingMode(nextMode);
    setMarkupMultiplier(nextMarkup);
    setRouteDrafts(nextRoutes);
    setBaseline({ basic: nextBasic, capabilities: nextCapabilities, pricing: nextPricing, pricingMode: nextMode, markupMultiplier: nextMarkup, routes: nextRoutes });
    setNewAlias("");
  }, []);

  const loadDetail = useCallback(async (modelKey: string) => {
    setLoading(true);
    try {
      const next = await request<AdminAiModelDetail>(`/v1/admin/ai-models/${encodeURIComponent(modelKey)}`);
      setSelectedKey(modelKey);
      applyDetail(next);
    } finally {
      setLoading(false);
    }
  }, [applyDetail, request]);

  const refreshCenter = useCallback(async (preferredKey?: string) => {
    setLoading(true);
    try {
      const [modelPage, unmappedPage, usagePage] = await Promise.all([
        request<{ items: AdminAiModelSummary[] }>("/v1/admin/ai-models/"),
        request<{ items: AiUpstreamDiscovery[] }>("/v1/admin/ai-models/unmapped"),
        request<AdminAiUsageModelBindings>("/v1/admin/ai-models/usage-model-bindings"),
      ]);
      setSupported(true);
      setModels(modelPage.items);
      setUnmapped(unmappedPage.items);
      setUsageBindings(usagePage);
      setUsageDrafts({
        IMAGE_ANALYSIS: usagePage.items.find((item) => item.key === "IMAGE_ANALYSIS")?.canonicalModelId ?? "",
        CANVAS_TEXT: usagePage.items.find((item) => item.key === "CANVAS_TEXT")?.canonicalModelId ?? "",
        WEB_SEARCH: usagePage.items.find((item) => item.key === "WEB_SEARCH")?.canonicalModelId ?? "",
      });
      const searchBinding = usagePage.items.find((item) => item.key === "WEB_SEARCH");
      setSearchBilling(searchBinding?.canonicalModelId && searchBinding.fixedCredits === null ? "token" : "fixed");
      setUsageFixedCreditDrafts({
        IMAGE_ANALYSIS: usagePage.items.find((item) => item.key === "IMAGE_ANALYSIS")?.fixedCredits ?? "1",
        CANVAS_TEXT: usagePage.items.find((item) => item.key === "CANVAS_TEXT")?.fixedCredits ?? "1",
        WEB_SEARCH: usagePage.items.find((item) => item.key === "WEB_SEARCH")?.fixedCredits ?? "0",
      });
      setCreateDrafts((current) => Object.fromEntries(unmappedPage.items.map((item) => {
        const inferred = createDraftFor(item);
        const existing = current[item.id];
        return [item.id, existing?.modality === inferred.modality ? existing : {
          ...inferred,
          canonicalModelKey: existing?.canonicalModelKey ?? inferred.canonicalModelKey,
          displayName: existing?.displayName ?? inferred.displayName,
          visible: existing?.visible ?? inferred.visible,
          enabled: existing?.enabled ?? inferred.enabled,
        }];
      })));
      setMappingTargets((current) => Object.fromEntries(unmappedPage.items.map((item) => {
        const modality = effectiveDiscoveryModality(item);
        const currentModel = modelPage.items.find((model) => model.canonicalModelKey === current[item.id]);
        const currentIsCompatible = currentModel && (!modality || currentModel.modality === modality);
        const candidate = modality
          ? modelPage.items.find((model) => model.modality === modality)
          : undefined;
        return [item.id, currentIsCompatible ? current[item.id]! : candidate?.canonicalModelKey ?? ""];
      })));
      const key = preferredKey && modelPage.items.some((item) => item.canonicalModelKey === preferredKey)
        ? preferredKey
        : modelPage.items[0]?.canonicalModelKey ?? "";
      if (key) {
        const next = await request<AdminAiModelDetail>(`/v1/admin/ai-models/${encodeURIComponent(key)}`);
        setSelectedKey(key);
        applyDetail(next);
      } else {
        setSelectedKey("");
        setDetail(null);
        setBaseline(null);
      }
    } catch (reason) {
      if (isModelCenterUnavailable(reason)) {
        setSupported(false);
        setModels([]);
        setUnmapped([]);
        setUsageBindings({ items: [], candidates: { IMAGE_ANALYSIS: [], CANVAS_TEXT: [], WEB_SEARCH: [] } });
        setDetail(null);
      } else {
        onError(reasonMessage(reason, "AI 模型目录读取失败"));
      }
    } finally {
      setLoading(false);
    }
  }, [applyDetail, onError, request]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) return refreshCenter();
    });
    return () => { active = false; };
  }, [refreshCenter]);

  const perform = async (operation: () => Promise<unknown>, message: string, preferredKey = selectedKey) => {
    setBusy(true);
    try {
      await operation();
      onNotice(message);
      await refreshCenter(preferredKey);
      return true;
    } catch (reason) {
      onError(operationErrorMessage(reason, "操作失败"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveSettings = async (refresh = true) => {
    if (!detail) return false;
    const sortOrder = Number(basic.sortOrder);
    if (!Number.isInteger(sortOrder)) {
      onError("排序必须是整数");
      return false;
    }
    try {
      validateCapabilitiesDraft(capabilities);
      check8kActivation(detail, capabilities);
    } catch (reason) {
      onError(reasonMessage(reason, "模型能力格式错误"));
      return false;
    }
    const operation = () => request(`/v1/admin/ai-models/${encodeURIComponent(detail.canonicalModelKey)}`, {
      method: "PATCH",
      body: JSON.stringify({ ...basic, sortOrder, defaultRouteId: basic.defaultRouteId || null, capabilities, expectedUpdatedAt: detail.updatedAt }),
    });
    if (refresh) return perform(operation, "模型设置已保存");
    await operation();
    return true;
  };

  const savePendingPrice = async (refresh = true) => {
    if (!detail) return false;
    let next: JsonObject;
    try {
      next = normalizedPrice(detail, capabilities, pricing);
    } catch (reason) {
      onError(reasonMessage(reason, "售价格式错误"));
      return false;
    }
    const operation = () => request(`/v1/admin/ai-models/${encodeURIComponent(detail.canonicalModelKey)}/pricing/pending`, {
      method: "PUT",
      body: JSON.stringify(next),
    });
    if (refresh) return perform(operation, "售价修改已保存为待发布版本");
    await operation();
    return true;
  };

  const savePricingPolicy = async (refresh = true) => {
    if (!detail) return false;
    const multiplier = Number(markupMultiplier);
    if (!Number.isFinite(multiplier) || multiplier <= 0 || multiplier > 100) {
      onError("成本加价倍数必须大于 0 且不超过 100");
      return false;
    }
    const operation = () => request(`/v1/admin/ai-models/${encodeURIComponent(detail.canonicalModelKey)}/pricing/policy`, {
      method: "PATCH",
      body: JSON.stringify({ pricingMode, markupMultiplier }),
    });
    if (refresh) return perform(operation, "定价策略已保存，用户当前售价没有改变");
    await operation();
    return true;
  };

  const saveRoute = async (route: AiModelRoute, refresh = true) => {
    const draft = routeDrafts[route.id];
    if (!draft) return false;
    const priority = Number(draft.priority);
    if (!Number.isInteger(priority) || priority < 0) {
      onError("渠道优先级必须是非负整数");
      return false;
    }
    const costProfile = routeCostForSave(detail?.modality, draft.costProfile, baseline?.routes[route.id]?.costProfile);
    const capabilitiesOverride = draft.capabilitiesOverride === null
      ? null
      : withoutBlankValues(draft.capabilitiesOverride) as JsonObject;
    const capabilitiesChanged = JSON.stringify(capabilitiesOverride)
      !== JSON.stringify(route.capabilitiesOverride);
    const adapterKey = draft.adapterKey || null;
    let adapterConfig: JsonObject | null = null;
    const executionMode = imageRouteExecutionMode(draft.executionMode);
    const executionConfig = draft.executionConfig === null
      ? null
      : withoutBlankValues(draft.executionConfig) as JsonObject;
    const adapterChanged = detail?.modality !== "chat"
      && adapterKey !== (route.adapterKey ?? null);
    const executionModeChanged = detail?.modality === "image"
      && executionMode !== imageRouteExecutionMode(route.executionMode);
    const executionConfigChanged = detail?.modality === "image"
      && JSON.stringify(executionConfig) !== JSON.stringify(route.executionConfig ?? null);
    try {
      const preparedAdapterConfig = imageAdapterConfigWithRequestParametersDraft(
        draft.adapterKey, draft.adapterConfig, draft.requestParametersDraft,
      );
      if (detail?.modality === "video" && preparedAdapterConfig) {
        validateAdapterConfigDraft(preparedAdapterConfig, draft.adapterKey);
      }
      adapterConfig = preparedAdapterConfig === null ? null : withoutBlankValues(preparedAdapterConfig) as JsonObject;
      if (adapterConfig && preparedAdapterConfig?.requestParameters !== undefined) {
        adapterConfig.requestParameters = preparedAdapterConfig.requestParameters;
      }
      if (costProfile) validateCostProfileDraft(costProfile);
      if (capabilitiesOverride) validateCapabilitiesDraft(capabilitiesOverride);
      if (adapterConfig) validateAdapterConfigDraft(adapterConfig, draft.adapterKey);
      if (detail?.modality === "image") {
        validateImageRouteExecutionDraft(executionMode, executionConfig);
        validateImageTaskOperationsDraft(draft.adapterKey, executionMode, adapterConfig, executionConfig);
      }
    } catch (reason) {
      onError(reasonMessage(reason, "上游成本格式错误"));
      return false;
    }
    const adapterConfigChanged = detail?.modality !== "chat"
      && JSON.stringify(adapterConfig) !== JSON.stringify(route.adapterConfig ?? null);
    const operation = () => request(`/v1/admin/ai-models/routes/${encodeURIComponent(route.id)}`, {
      method: "PATCH",
      body: JSON.stringify({
        priority,
        costProfile,
        ...(capabilitiesChanged ? { capabilitiesOverride } : {}),
        ...(adapterChanged ? { adapterKey } : {}),
        ...(adapterConfigChanged ? { adapterConfig } : {}),
        ...(executionModeChanged ? { executionMode } : {}),
        ...(executionConfigChanged ? { executionConfig } : {}),
        expectedUpdatedAt: route.updatedAt,
      }),
    });
    if (refresh) return perform(operation, "上游渠道设置已保存");
    await operation();
    return true;
  };

  const saveAllDrafts = async () => {
    if (!detail || !baseline) return true;
    setBusy(true);
    try {
      const settingsChanged = JSON.stringify({ basic, capabilities }) !== JSON.stringify({ basic: baseline.basic, capabilities: baseline.capabilities });
      const pricingChanged = JSON.stringify(pricing) !== JSON.stringify(baseline.pricing);
      const policyChanged = pricingMode !== baseline.pricingMode || markupMultiplier !== baseline.markupMultiplier;
      if (settingsChanged && !await saveSettings(false)) return false;
      if (pricingChanged && !await savePendingPrice(false)) return false;
      if (policyChanged && !await savePricingPolicy(false)) return false;
      for (const route of detail.routes) {
        if (JSON.stringify(routeDrafts[route.id]) !== JSON.stringify(baseline.routes[route.id])) {
          if (!await saveRoute(route, false)) return false;
        }
      }
      onNotice("未保存修改已保存");
      return true;
    } catch (reason) {
      onError(operationErrorMessage(reason, "保存失败"));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const requestNavigation = (label: string, action: () => void) => {
    if (dirty) setPendingNavigation({ label, action });
    else action();
  };

  const selectModel = (modelKey: string) => requestNavigation("切换模型", () => { void loadDetail(modelKey); });
  const changeView = (next: CenterView) => requestNavigation("切换页面", () => {
    if (next === "archived" || view === "archived") setQuery("");
    setView(next);
  });

  const toggleRoute = async (route: AiModelRoute, enabled: boolean) => {
    const enabledRoutes = detail?.routes.filter((item) => item.enabled) ?? [];
    const needsWarning = !enabled && (enabledRoutes.length === 1 || detail?.defaultRouteId === route.id);
    const execute = async () => { await perform(() => request(`/v1/admin/ai-models/routes/${encodeURIComponent(route.id)}`, {
      method: "PATCH",
      body: JSON.stringify({ enabled, expectedUpdatedAt: route.updatedAt }),
    }), enabled ? "渠道已启用" : "渠道已停用"); };
    if (needsWarning) {
      setConfirmation({
        title: "停用当前关键渠道？",
        message: "停用后该模型可能暂时没有可用上游渠道。系统会自动修复默认渠道，但不会改动用户售价。",
        confirmLabel: "确认停用",
        danger: true,
        action: execute,
      });
    } else await execute();
  };

  const setDefaultRoute = async (route: AiModelRoute) => {
    if (!detail || !route.enabled) return;
    await perform(() => request(`/v1/admin/ai-models/${encodeURIComponent(detail.canonicalModelKey)}`, {
      method: "PATCH",
      body: JSON.stringify({ defaultRouteId: route.id, expectedUpdatedAt: detail.updatedAt }),
    }), `${route.channel?.name ?? route.provider} 已设为默认渠道`);
  };

  const confirmRemap = async () => {
    if (!detail || !remapRoute || !remapTarget || !remapRoute.canonicalModelId) return;
    const target = models.find((model) => model.canonicalModelKey === remapTarget);
    if (!target || target.modality !== detail.modality) {
      onError("只能映射到相同类型的模型");
      return;
    }
    const succeeded = await perform(() => request(`/v1/admin/ai-models/routes/${encodeURIComponent(remapRoute.id)}/remap`, {
      method: "POST",
      body: JSON.stringify({ canonicalModelKey: target.canonicalModelKey, currentCanonicalModelId: remapRoute.canonicalModelId, expectedUpdatedAt: remapRoute.updatedAt }),
    }), `上游渠道已改为映射到 ${target.displayName}`, target.canonicalModelKey);
    if (succeeded) {
      setRemapRoute(null);
      setRemapTarget("");
    }
  };

  const unmapRoute = (route: AiModelRoute) => {
    if (!detail || !route.canonicalModelId) return;
    const onlyRoute = detail.routes.filter((item) => item.enabled).length <= 1;
    const isDefault = detail.defaultRouteId === route.id;
    setConfirmation({
      title: "解除上游映射？",
      message: <><p>解除后，该上游模型会重新进入“未映射模型”列表；Route ID、上游模型名、成本和同步记录都会保留。</p>{(onlyRoute || isDefault) && <strong>解除后该模型将暂时没有可用上游渠道。</strong>}</>,
      confirmLabel: "确认解除映射",
      danger: true,
      action: async () => { await perform(() => request(`/v1/admin/ai-models/routes/${encodeURIComponent(route.id)}/unmap`, {
        method: "POST",
        body: JSON.stringify({ currentCanonicalModelId: route.canonicalModelId, expectedUpdatedAt: route.updatedAt }),
      }), "上游模型已解除映射并进入待处理列表"); },
    });
  };

  const mapDiscovery = async (discovery: AiUpstreamDiscovery) => {
    const target = mappingTargets[discovery.id];
    const targetModel = models.find((model) => model.canonicalModelKey === target);
    const modality = effectiveDiscoveryModality(discovery);
    if (!modality) {
      onError("请先为上游模型明确选择类型");
      return;
    }
    if (!target || !targetModel || targetModel.modality !== modality) {
      onError("请选择相同类型的 Canonical 模型");
      return;
    }
    await perform(() => request(`/v1/admin/ai-models/unmapped/${encodeURIComponent(discovery.id)}/map`, {
      method: "POST",
      body: JSON.stringify({ canonicalModelKey: target }),
    }), `${discovery.upstreamModelId} 已映射；新渠道默认保持停用`, target);
  };

  const createCanonical = async (event: FormEvent, discovery: AiUpstreamDiscovery) => {
    event.preventDefault();
    const draft = createDrafts[discovery.id] ?? createDraftFor(discovery);
    if (!draft.modality) {
      onError("请先为上游模型明确选择类型");
      return;
    }
    try {
      validateCapabilitiesDraft(draft.capabilities);
    } catch (reason) {
      onError(reasonMessage(reason, "模型能力格式错误"));
      return;
    }
    await perform(() => request(`/v1/admin/ai-models/unmapped/${encodeURIComponent(discovery.id)}/create`, {
      method: "POST",
      body: JSON.stringify(draft),
    }), "新模型已创建并完成映射；上游渠道默认保持停用", draft.canonicalModelKey);
  };

  const ignoreDiscovery = (discovery: AiUpstreamDiscovery) => setConfirmation({
    title: "忽略这个上游模型？",
    message: "忽略后它不会出现在待处理列表中；后续同步会保留这项人工决定。",
    confirmLabel: "确认忽略",
    danger: true,
    action: async () => { await perform(() => request(`/v1/admin/ai-models/unmapped/${encodeURIComponent(discovery.id)}/ignore`, { method: "POST" }), "上游模型已忽略"); },
  });

  const addAlias = async () => {
    if (!detail || !newAlias.trim()) return;
    await perform(() => request(`/v1/admin/ai-models/${encodeURIComponent(detail.canonicalModelKey)}/aliases`, {
      method: "POST",
      body: JSON.stringify({ alias: newAlias.trim() }),
    }), "兼容名称已添加");
  };

  const deleteAlias = (alias: AdminAiModelDetail["aliases"][number]) => {
    if (!detail) return;
    setConfirmation({
      title: "删除兼容名称？",
      message: `删除“${alias.alias}”后，使用该旧名称的请求可能无法识别。`,
      confirmLabel: "确认删除",
      danger: true,
      action: async () => { await perform(() => request(`/v1/admin/ai-models/${encodeURIComponent(detail.canonicalModelKey)}/aliases/${encodeURIComponent(alias.id)}`, { method: "DELETE" }), "兼容名称已删除"); },
    });
  };

  const updateDiscoveryModality = async (
    discovery: AiUpstreamDiscovery,
    value: string,
  ) => {
    const modalityOverride = value ? value as AiModelModality : null;
    setBusy(true);
    try {
      const updated = await request<AiUpstreamDiscovery>(
        `/v1/admin/ai-models/unmapped/${encodeURIComponent(discovery.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ modalityOverride }),
        },
      );
      const nextDraft = createDraftFor(updated);
      setUnmapped((current) => current.map((item) => item.id === updated.id ? updated : item));
      setCreateDrafts((current) => ({
        ...current,
        [updated.id]: {
          ...nextDraft,
          canonicalModelKey: current[updated.id]?.canonicalModelKey ?? nextDraft.canonicalModelKey,
          displayName: current[updated.id]?.displayName ?? nextDraft.displayName,
          visible: current[updated.id]?.visible ?? nextDraft.visible,
          enabled: current[updated.id]?.enabled ?? nextDraft.enabled,
        },
      }));
      const modality = effectiveDiscoveryModality(updated);
      setMappingTargets((current) => {
        const selected = models.find((model) => model.canonicalModelKey === current[updated.id]);
        const next = selected && modality && selected.modality === modality
          ? selected.canonicalModelKey
          : modality ? models.find((model) => model.modality === modality)?.canonicalModelKey ?? "" : "";
        return { ...current, [updated.id]: next };
      });
      onNotice(`${updated.upstreamModelId} 类型已更新`);
    } catch (reason) {
      onError(operationErrorMessage(reason, "模型类型更新失败"));
    } finally {
      setBusy(false);
    }
  };

  const usageModelLabels: Record<AiUsageModelKey, string> = {
    IMAGE_ANALYSIS: "图片分析",
    CANVAS_TEXT: "文字节点 / 提示词优化",
    WEB_SEARCH: "联网搜索",
  };
  const saveUsageBinding = async (key: AiUsageModelKey) => {
    const canonicalModelId = usageDrafts[key];
    const fixedCredits = key === "WEB_SEARCH" && searchBilling === "token" ? null : usageFixedCreditDrafts[key].trim();
    if (!canonicalModelId) {
      onError("请选择可用的 Chat 模型");
      return;
    }
    if (fixedCredits !== null && !/^(?:0|[1-9]\d{0,11})(?:\.\d{1,6})?$/.test(fixedCredits)) {
      onError("固定收费必须是非负数，最多保留 6 位小数");
      return;
    }
    await perform(() => request(`/v1/admin/ai-models/usage-model-bindings/${key}`, {
      method: "PATCH",
      body: JSON.stringify({ canonicalModelId, fixedCredits }),
    }), `${usageModelLabels[key]}任务模型已保存`);
  };

  const archiveModel = (model: ModelTarget) => {
    const usages = usageBindings.items.filter(item => item.canonicalModelId === model.id);
    if (usages.length) {
      setConfirmation({
        title: "请先更换任务模型",
        message: `「${usages.map(item => usageModelLabels[item.key]).join("、")}」仍在使用“${model.displayName}”。请选择其他模型，保存后再删除。`,
        confirmLabel: "前往任务模型",
        action: async () => { setView("usage"); },
      });
      return;
    }
    setConfirmation({
      title: "删除这个模型？",
      message: <><p>“{model.displayName}”（{model.canonicalModelKey}）将立即停用并从用户端和常用列表移除。</p>
        <strong>渠道映射、价格版本和历史账单都会保留。可在「已删除」中恢复。</strong></>,
      confirmLabel: "确认删除模型",
      danger: true,
      action: async () => {
        await perform(() => request(`/v1/admin/ai-models/${encodeURIComponent(model.canonicalModelKey)}/archive`, {
          method: "POST",
          body: JSON.stringify({ expectedUpdatedAt: model.updatedAt }),
        }), `${model.displayName} 已移至「已删除」`, model.canonicalModelKey === selectedKey ? "" : selectedKey);
      },
    });
  };

  const restoreModel = (model: ArchivedModel) => {
    setConfirmation({
      title: "恢复这个模型？",
      message: `“${model.displayName}”（${model.canonicalModelKey}）将回到模型列表，仍保持隐藏和停用。请核对渠道和价格后再发布。`,
      confirmLabel: "确认恢复",
      action: async () => {
        const restored = await perform(() => request(`/v1/admin/ai-models/${encodeURIComponent(model.canonicalModelKey)}/restore`, {
          method: "POST",
          body: JSON.stringify({ expectedUpdatedAt: model.updatedAt }),
        }), `${model.displayName} 已恢复，仍保持隐藏和停用`, model.canonicalModelKey);
        if (restored) {
          setQuery("");
          setStatusFilter("all");
          setView("all");
        }
      },
    });
  };

  const deleteModel = () => {
    if (!detail) return;
    const model = detail;
    setConfirmation({
      title: "永久删除这个模型？",
      message: <><p>将删除“{model.displayName}”及其未发布配置和兼容名称。此操作无法撤销。</p><strong>仅未启用、未展示、没有渠道、没有价格版本和调用记录的草稿模型允许删除。</strong></>,
      confirmLabel: "确认永久删除",
      danger: true,
      action: async () => { await perform(() => request(`/v1/admin/ai-models/${encodeURIComponent(model.canonicalModelKey)}`, {
        method: "DELETE",
        body: JSON.stringify({ expectedUpdatedAt: model.updatedAt }),
      }), `${model.displayName} 已删除`, ""); },
    });
  };

  const publishPrice = () => {
    if (!detail?.pricing?.pendingPrice) return;
    setConfirmation({
      title: "发布新价格？",
      message: <><p>发布后，新请求将按照新价格计费。已经开始的任务仍按原价格版本结算。</p><strong>价格版本：V{detail.pricing.currentVersion?.version ?? 0} → V{(detail.pricing.currentVersion?.version ?? 0) + 1}</strong></>,
      confirmLabel: "确认发布",
      action: async () => { await perform(() => request(`/v1/admin/ai-models/${encodeURIComponent(detail.canonicalModelKey)}/pricing/publish`, { method: "POST" }), "新价格版本已发布"); },
    });
  };

  const discardPendingPrice = () => {
    if (!detail) return;
    setConfirmation({
      title: "放弃待发布价格？",
      message: "这只会清除准备发布的新价格，不会改变当前生效价格或历史版本。",
      confirmLabel: "放弃修改",
      danger: true,
      action: async () => { await perform(() => request(`/v1/admin/ai-models/${encodeURIComponent(detail.canonicalModelKey)}/pricing/pending`, { method: "DELETE" }), "待发布价格已清除"); },
    });
  };

  const syncProvider = async (provider?: AdminProvider) => {
    setBusy(true);
    try {
      const result = await request<SyncResult>(provider
        ? `/v1/admin/ai-models/sync/${encodeURIComponent(provider.id)}`
        : "/v1/admin/ai-models/sync", { method: "POST" });
      setSyncResult(result);
      setShowChanges(true);
      onNotice(provider ? `${provider.name} 同步完成` : "全部上游模型同步完成");
      await refreshCenter(selectedKey);
    } catch (reason) {
      onError(reasonMessage(reason, "上游同步失败"));
    } finally {
      setBusy(false);
    }
  };

  const filteredModels = useMemo(() => models.filter((model) => {
    if (view === "archived" || view === "usage" || view === "unmapped") return false;
    if (view !== "all" && !modelMatchesModality(model, view)) return false;
    if (!matchesModelSearch(model, query)) return false;
    if (statusFilter === "visible" && !model.visible) return false;
    if (statusFilter === "hidden" && model.visible) return false;
    if (statusFilter === "enabled" && !model.enabled) return false;
    if (statusFilter === "disabled" && model.enabled) return false;
    if (statusFilter === "no-route" && model.routes.some(operationalRoute)) return false;
    if (statusFilter === "cost-warning" && !model.routes.some((route) => route.pricingSyncStatus.startsWith("WARNING"))) return false;
    if (statusFilter === "pending" && !model.pendingPrice) return false;
    return true;
  }), [models, query, statusFilter, view]);

  const filteredUnmapped = useMemo(() => unmapped.filter((item) => (
    !query.trim() || `${item.upstreamModelId} ${item.provider} ${item.channel.name}`.toLowerCase().includes(query.trim().toLowerCase())
  )), [query, unmapped]);

  const selectedSummary = models.find((model) => model.canonicalModelKey === selectedKey) ?? null;
  const currentPrice = detail?.pricing?.currentVersion?.pricing ?? null;
  const selectedCost = selectedSummary?.currentRoute?.costProfile ?? lowestRouteCost(detail?.routes ?? [])?.costProfile ?? null;
  const currentMargin = marginDetails(currentPrice, selectedCost);
  const pendingDiff = priceDiffRows(currentPrice, detail?.pricing?.pendingPrice ?? null);
  const attentionModels = models.filter((model) => model.pendingPrice || model.routes.some((route) => route.pricingSyncStatus.startsWith("WARNING") || !route.upstreamAvailable));
  const syncChanges = syncResult?.changes ?? [];
  const canDeleteSelectedModel = Boolean(detail
    && detail.status === "DRAFT"
    && !detail.enabled
    && !detail.visible
    && detail.routes.length === 0
    && detail.priceVersions.length === 0
    && (detail._count?.requests ?? 0) === 0
    && (detail._count?.billingSettlements ?? 0) === 0
    && (detail._count?.usageBindings ?? 0) === 0);

  if (!supported) return (
    <section className={`${styles.panel} ${styles.modelCenterUnavailable}`}>
      <span>AI MODEL CENTER</span>
      <h2>模型中心尚未启用</h2>
      <p>当前服务端尚未提供 AI Model Center，请先完成服务端迁移后再管理模型与价格。</p>
    </section>
  );

  return (
    <div className={styles.modelCenterV2}>
      <header className={styles.modelCenterHero}>
        <div><span>AI MODEL OPERATIONS</span><h2>AI 模型管理</h2><p>管理用户看到的模型、实际调用渠道、采购成本和用户售价。成本同步不会自动改变售价。</p></div>
        <div className={styles.modelCenterMetrics}>
          <article><small>全部模型</small><strong>{models.length}</strong></article>
          <article><small>正常调用</small><strong>{models.filter((model) => model.enabled && model.routes.some(operationalRoute)).length}</strong></article>
          <article data-warning={unmapped.length > 0}><small>待映射</small><strong>{unmapped.length}</strong></article>
        </div>
      </header>

      <section className={styles.modelCommandBar}>
        <nav aria-label="模型类型">
          {(["all", "chat", "image", "video", "audio", "usage", "unmapped", "archived"] as const).map((item) => (
            <button key={item} type="button" data-active={view === item} aria-pressed={view === item} disabled={busy} onClick={() => changeView(item)}>{item === "all" ? "全部" : item === "usage" ? "任务模型" : item === "archived" ? "已删除" : item === "unmapped" ? `未映射 ${unmapped.length}` : modalityLabel[item]}</button>
          ))}
        </nav>
        <div className={styles.modelSearchFilters}>
          {view !== "usage" && <input type="search" placeholder="搜索模型、渠道或上游名称" value={query} onChange={(event) => setQuery(event.target.value)} />}
          {view !== "unmapped" && view !== "usage" && view !== "archived" && <select aria-label="状态筛选" value={statusFilter} onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}><option value="all">全部状态</option><option value="visible">用户可见</option><option value="hidden">已隐藏</option><option value="enabled">允许调用</option><option value="disabled">已停用</option><option value="no-route">无上游</option><option value="cost-warning">成本异常</option><option value="pending">价格待发布</option></select>}
        </div>
        <SyncMenu providers={providers} busy={busy} sync={syncProvider} />
      </section>

      {syncResult && <section className={styles.syncResult}><div><span>同步完成</span><strong>{syncResult.failedProviders ? `${syncResult.failedProviders} 个渠道失败` : "上游数据已刷新"}</strong></div><dl><div><dt>发现新模型</dt><dd>{syncResult.newModels}</dd></div><div><dt>成本变化</dt><dd>{syncResult.costChanges}</dd></div><div><dt>状态变化</dt><dd>{syncResult.statusChanges}</dd></div><div><dt>未映射模型</dt><dd>{syncResult.unmapped}</dd></div></dl><button type="button" onClick={() => setShowChanges((current) => !current)}>{showChanges ? "收起变化" : "查看变化"}</button></section>}

      {showChanges && <section className={styles.changeCenter}><header><div><span>待处理变化</span><h3>需要运营确认的事项</h3></div><strong>{syncChanges.length + attentionModels.length}</strong></header><div>{syncChanges.slice(0, 8).map((item, index) => { const model = models.find((candidate) => candidate.id === item.canonicalModelId); return <button type="button" key={`${item.providerId}:${item.upstreamModelId}:${item.kind}:${index}`} onClick={() => model ? selectModel(model.canonicalModelKey) : setView("unmapped")}><b>{item.kind === "NEW_MODEL" ? "新上游模型" : item.kind === "COST_CHANGED" ? "成本变化" : "状态变化"}</b><span>{item.providerName} · {item.upstreamModelId}</span><small>{item.kind === "COST_CHANGED" ? `${costSummary(jsonObjectOrNull(item.before))} → ${costSummary(jsonObjectOrNull(item.after))}；用户售价保持不变` : item.kind === "STATUS_CHANGED" ? `${String(item.before ?? "未知")} → ${String(item.after ?? "未知")}` : model ? `已识别为 ${model.displayName}，新渠道默认停用` : "等待映射"}</small></button>; })}{attentionModels.slice(0, 6).map((model) => <button type="button" key={model.id} onClick={() => selectModel(model.canonicalModelKey)}><b>{model.pendingPrice ? "价格待发布" : "渠道需处理"}</b><span>{model.displayName}</span><small>{model.pendingPrice ? `${priceSummary(model.currentPrice)} → ${priceSummary(model.pendingPrice)}` : "用户售价保持不变"}</small></button>)}</div>{!syncChanges.length && !attentionModels.length && <p>没有待处理变化</p>}</section>}

      {view === "archived" ? (
        <ArchivedModelTable request={request} query={query} busy={busy || loading} restore={restoreModel} />
      ) : view === "usage" ? (
        <section className={styles.modelEditor} aria-busy={loading || busy}>
          <header className={styles.modelEditorHeader}>
            <div><h3>任务模型</h3><p>按任务设置调用模型、渠道和积分。</p></div>
          </header>
          <div className={styles.editorSectionGrid}>
            {(["IMAGE_ANALYSIS", "CANVAS_TEXT", "WEB_SEARCH"] as const).map((key) => {
              const isAnalysis = key === "IMAGE_ANALYSIS";
              const binding = usageBindings.items.find((item) => item.key === key);
              const isSearch = key === "WEB_SEARCH";
              const availableModels = usageBindings.candidates[key] ?? [];
              const candidates = isSearch && searchBilling === "token"
                ? availableModels.filter(candidate => candidate.billingType === "token")
                : availableModels;
              const excluded = usageBindings.imageAnalysisExcluded ?? [];
              const selectedStillAvailable = candidates.some((candidate) => candidate.id === usageDrafts[key]);
              const currentRouteLabel = binding?.route
                ? `${binding.route.channel?.name ?? binding.route.provider} · ${binding.route.upstreamModelId}`
                : "无可用调用路由";
              return <section className={styles.editorCard} key={key}>
                <header><div><h4>{usageModelLabels[key]}</h4></div><button type="button" disabled={busy || !selectedStillAvailable} onClick={() => void saveUsageBinding(key)}>{busy ? "正在保存…" : "保存"}</button></header>
                <p className={styles.taskModelHint}>{isAnalysis ? `当前有 ${candidates.length} 个可选模型。模型需已发布、启用，并有可用且支持图片输入的路由。` : isSearch
                  ? "为 SearXNG 找到的网页排序。模型不可用时继续使用搜索引擎排序。"
                  : "画布文字节点与提示词优化共用此模型。"}</p>
                <div className={styles.formGrid}>
                  <label><strong>任务模型</strong><select aria-label={`${key === "CANVAS_TEXT" ? "文字节点" : usageModelLabels[key]}任务模型`} value={usageDrafts[key]} onChange={(event) => setUsageDrafts((current) => ({ ...current, [key]: event.target.value }))}>
                    <option value="">请选择模型</option>
                    {usageDrafts[key] && !selectedStillAvailable && <option value={usageDrafts[key]}>{binding?.displayName ?? binding?.canonicalModelKey ?? "当前模型"}（当前不可用）</option>}
                    {candidates.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.displayName} · {candidate.canonicalModelKey}</option>)}
                  </select></label>
                  {isSearch && <label><strong>计费方式</strong><select aria-label="联网搜索计费方式" value={searchBilling} onChange={event => setSearchBilling(event.target.value === "token" ? "token" : "fixed")}>
                    <option value="fixed">固定积分</option>
                    <option value="token">按 Token</option>
                  </select>{searchBilling === "token" && <small>按所选模型发布的 Token 售价结算。</small>}</label>}
                  {(!isSearch || searchBilling === "fixed") && <label><strong>固定收费</strong><input aria-label={`${key} 固定收费`} inputMode="decimal" value={usageFixedCreditDrafts[key]} onChange={(event) => setUsageFixedCreditDrafts((current) => ({ ...current, [key]: event.target.value }))} /><small>积分 / 次</small></label>}
                  <label><strong>当前调用路由</strong><input value={currentRouteLabel} disabled /></label>
                </div>
                {!binding?.operational && <div className={styles.inlineWarning}>{key === "WEB_SEARCH" ? "当前使用搜索引擎排序。选择模型并保存后启用模型排序。" : "当前任务无法调用，请选择一个可用模型并保存。"}</div>}
                {isAnalysis && excluded.length > 0 && <details className={styles.taskModelDiagnostics}>
                  <summary>查看其他模型为何不可选（{excluded.length}）</summary>
                  <ul>{excluded.map((model) => <li key={model.id}>
                    <button type="button" className={styles.ghost} title={model.canonicalModelKey} onClick={() => requestNavigation("查看 Chat 模型", () => {
                      setStatusFilter("all");
                      setQuery("");
                      setView("chat");
                      void loadDetail(model.canonicalModelKey);
                    })}>{model.displayName}</button>
                    <span>{imageAnalysisReasons[model.reason]}</span>
                  </li>)}</ul>
                </details>}
              </section>;
            })}
            <CanvasLayerTaskCards request={request} onError={onError} onNotice={onNotice} />
          </div>
        </section>
      ) : view === "unmapped" ? (
        <section className={styles.unmappedWorkspace}>
          <header><div><span>REVIEW QUEUE</span><h3>未映射模型</h3><p>新上游不会自动合并，也不会自动向用户开放。</p></div><strong>{filteredUnmapped.length}</strong></header>
          <div className={styles.unmappedTable}>
            {filteredUnmapped.map((discovery) => {
              const draft = createDrafts[discovery.id] ?? createDraftFor(discovery);
              const modality = effectiveDiscoveryModality(discovery);
              const compatible = modality ? models.filter((model) => model.modality === modality) : [];
              return <article key={discovery.id}>
                <div className={styles.discoveryIdentity}><strong>{discovery.upstreamModelId}</strong><small>{discovery.channel.name} · {discovery.provider}</small></div>
                <label className={styles.discoveryModality}><span>类型</span><select aria-label={`类型 ${discovery.upstreamModelId}`} disabled={busy} value={modality ?? ""} onChange={(event) => void updateDiscoveryModality(discovery, event.target.value)}><option value="">待确认</option><option value="chat">Chat</option><option value="image">图片</option><option value="video">视频</option><option value="audio">音乐</option></select>{discovery.modalityOverride && <small>人工覆盖</small>}</label>
                <span>{discoveryCapabilitySummary(discovery)}</span>
                <span>{costSummary(discovery.discoveredCost)}</span>
                <span>{formatDateTime(discovery.lastSyncedAt)}</span>
                <div className={styles.discoveryActions}><select aria-label={`映射 ${discovery.upstreamModelId}`} value={mappingTargets[discovery.id] ?? ""} onChange={(event) => setMappingTargets((current) => ({ ...current, [discovery.id]: event.target.value }))}><option value="">{modality ? "选择已有模型" : "请先选择类型"}</option>{compatible.map((model) => <option key={model.id} value={model.canonicalModelKey}>{model.displayName}</option>)}</select><button type="button" disabled={busy || !modality || !mappingTargets[discovery.id]} onClick={() => void mapDiscovery(discovery)}>映射</button><button type="button" className={styles.ghost} onClick={() => setExpandedCreate(expandedCreate === discovery.id ? "" : discovery.id)}>创建新模型</button><button type="button" className={styles.textDanger} onClick={() => ignoreDiscovery(discovery)}>忽略</button></div>
                {expandedCreate === discovery.id && <form className={styles.createModelPanel} onSubmit={(event) => void createCanonical(event, discovery)}>
                  <header><div><strong>创建并映射新模型</strong><small>信息已根据上游检测结果预填</small></div><button type="button" className={styles.ghost} onClick={() => setExpandedCreate("")}>关闭</button></header>
                  <div className={styles.formGrid}><label><strong>显示名称</strong><input required value={draft.displayName} onChange={(event) => setCreateDrafts((current) => ({ ...current, [discovery.id]: { ...draft, displayName: event.target.value } }))} /></label><label><strong>客户端模型 ID</strong><input required value={draft.canonicalModelKey} onChange={(event) => setCreateDrafts((current) => ({ ...current, [discovery.id]: { ...draft, canonicalModelKey: canonicalKeyDraft(event.target.value) } }))} /></label><label><strong>类型</strong><select value={draft.modality} disabled><option value="">请先在列表中选择</option>{(["chat", "image", "video", "audio"] as const).map((item) => <option key={item} value={item}>{modalityLabel[item]}</option>)}</select></label><label><strong>计费方式</strong><select disabled={!draft.modality} value={draft.billingType} onChange={(event) => setCreateDrafts((current) => ({ ...current, [discovery.id]: { ...draft, billingType: event.target.value } }))}>{draft.modality && billingTypesByModality[draft.modality].map((item) => <option key={item} value={item}>{item === "token" ? "按 Token" : item === "request" ? "按次" : item.includes("resolution") ? "按分辨率" : item.includes("second") ? "按秒" : "固定价格"}</option>)}</select></label></div>
                  <div className={styles.switchGrid}><SwitchField label="用户可见" hint="创建后出现在客户端列表" checked={draft.visible} onChange={(visible) => setCreateDrafts((current) => ({ ...current, [discovery.id]: { ...draft, visible } }))} /><SwitchField label="允许调用" hint="服务器接受新请求" checked={draft.enabled} onChange={(enabled) => setCreateDrafts((current) => ({ ...current, [discovery.id]: { ...draft, enabled } }))} /></div>
                  {draft.modality ? <CapabilitiesEditor modality={draft.modality} value={draft.capabilities} onChange={(next) => setCreateDrafts((current) => ({ ...current, [discovery.id]: { ...draft, capabilities: next } }))} compact /> : <p className={styles.inlineWarning}>请先在未映射列表中明确选择模型类型。</p>}
                  <footer><p>新 Route 会默认保持停用，确认成本与能力后再启用。</p><button disabled={busy || !draft.modality}>{busy ? "正在创建…" : "创建并映射"}</button></footer>
                </form>}
              </article>;
            })}
            {!filteredUnmapped.length && <p className={styles.empty}>没有待处理的上游模型</p>}
          </div>
        </section>
      ) : (
        <>
          <section className={styles.modelTablePanel}>
            <table className={styles.modelTable}>
              <thead><tr><th>模型</th><th>状态</th><th>用户可见</th><th>允许调用</th><th>上游</th><th>成本</th><th>售价</th><th>毛利率</th><th>价格状态</th><th>最后同步</th><th>操作</th></tr></thead>
              <tbody>{filteredModels.map((model) => {
                const costRoute = model.currentRoute ?? lowestRouteCost(model.routes);
                const margin = marginPercent(model.currentPrice, costRoute?.costProfile ?? null);
                return <tr key={model.id} data-selected={selectedKey === model.canonicalModelKey}><td><strong>{model.displayName}</strong><small>{modalityLabel[model.modality]} · {model.canonicalModelKey}</small></td><td><span className={styles.humanStatus} data-status={humanModelStatus(model)}>{humanModelStatus(model)}</span></td><td><i data-on={model.visible}>{model.visible ? "开" : "关"}</i></td><td><i data-on={model.enabled}>{model.enabled ? "开" : "关"}</i></td><td>{model.routes.length} 个渠道</td><td>{costSummary(costRoute?.costProfile ?? null)}</td><td>{priceSummary(model.currentPrice)}</td><td>{formatMargin(margin)}</td><td>{model.pendingPrice ? <b className={styles.pendingBadge}>有待发布修改</b> : `已发布 V${model.priceVersion ?? "-"}`}</td><td>{formatDateTime(model.lastSync)}</td><td>
                  <button type="button" disabled={busy || loading} onClick={() => selectModel(model.canonicalModelKey)}>编辑</button>
                  <button type="button" className={styles.textDanger} aria-label={`删除 ${model.displayName}`}
                    title={dirty ? "请先保存或放弃当前修改" : "移至已删除"}
                    disabled={busy || loading || dirty} onClick={() => archiveModel(model)}>删除</button>
                </td></tr>;
              })}</tbody>
            </table>
            {!filteredModels.length && <p className={styles.empty}>当前筛选下没有模型</p>}
          </section>

          {detail && <section className={styles.modelEditor} aria-busy={loading || busy}>
            <header className={styles.modelEditorHeader}><div><span>{detail.canonicalModelKey}</span><h3>{detail.displayName}</h3><p>{basic.routingMode === "LEGACY" ? "正在使用旧版兼容配置，不影响当前使用。" : "由已启用的上游渠道按优先级提供服务。"}</p></div><div><i data-on={detail.visible}>{detail.visible ? "用户可见" : "已隐藏"}</i><i data-on={detail.enabled}>{detail.enabled ? "允许调用" : "已停用"}</i>{dirty && <b>有未保存修改</b>}
              <button type="button" className={styles.textDanger} disabled={busy || loading || dirty} onClick={() => archiveModel(detail)}>删除模型</button>
              {canDeleteSelectedModel && <button type="button" className={styles.textDanger} disabled={busy || loading || dirty} onClick={deleteModel}>永久删除草稿</button>}
            </div></header>

            {basic.visible && !basic.enabled && <div className={styles.inlineWarning}>用户可以看到，但当前无法调用。</div>}
            {basic.status === "PUBLISHED" && basic.enabled && basic.routingMode === "MANAGED" && !detail.routes.some(operationalManagedRoute) && <div className={styles.inlineWarning}>无可用调用路由：该模型已发布并允许调用，但没有 enabled、upstream available、健康且渠道 ACTIVE 的 route。</div>}

            <div className={styles.editorSectionGrid}>
              <section className={styles.editorCard}>
                <header><div><span>01</span><h4>基本设置</h4></div><button type="button" disabled={busy} onClick={() => void saveSettings()}>{busy ? "正在保存…" : "保存设置"}</button></header>
                <div className={styles.formGrid}><label><strong>模型名称</strong><input value={basic.displayName} onChange={(event) => setBasic({ ...basic, displayName: event.target.value })} /></label><label><strong>模型类型</strong><input value={modalityLabel[detail.modality]} disabled /></label><label><strong>发布状态</strong><select value={basic.status} onChange={(event) => setBasic({ ...basic, status: event.target.value as BasicDraft["status"] })}><option value="DRAFT">草稿（客户端不可见）</option><option value="PUBLISHED">已发布</option><option value="RETIRED">已退役</option></select></label><label><strong>默认渠道</strong><select value={basic.defaultRouteId} onChange={(event) => setBasic({ ...basic, defaultRouteId: event.target.value })}><option value="">按优先级自动选择</option>{detail.routes.filter((route) => route.enabled).map((route) => <option key={route.id} value={route.id}>{route.channel?.name ?? route.provider}</option>)}</select></label><label><strong>排序</strong><input type="number" value={basic.sortOrder} onChange={(event) => setBasic({ ...basic, sortOrder: event.target.value })} /></label></div>
                <div className={styles.switchGrid}><SwitchField label="用户可见" hint="开启后出现在客户端模型列表" checked={basic.visible} onChange={(visible) => setBasic({ ...basic, visible })} /><SwitchField label="允许调用" hint="开启后服务器接受实际请求" checked={basic.enabled} onChange={(enabled) => setBasic({ ...basic, enabled })} /></div>
                <div className={styles.aliasManager}><header><div><strong>兼容名称</strong><small>旧客户端或上游名称仍可识别</small></div><div><input placeholder="输入兼容名称" value={newAlias} onChange={(event) => setNewAlias(event.target.value)} /><button type="button" disabled={busy || !newAlias.trim()} onClick={() => void addAlias()}>添加</button></div></header><div>{detail.aliases.map((alias) => <span key={alias.id}>{alias.alias}<small>{alias.source === "ADMIN" ? "手工兼容" : alias.source.includes("MAPPING") ? "上游映射" : "旧版兼容"}</small>{alias.source === "ADMIN" && <button type="button" aria-label={`删除 ${alias.alias}`} onClick={() => deleteAlias(alias)}>×</button>}</span>)}</div></div>
              </section>

              <section className={`${styles.editorCard} ${styles.pricingCard}`}>
                <header><div><span>02</span><h4>用户售价</h4></div><button type="button" disabled={busy} onClick={() => void savePendingPrice()}>{busy ? "正在保存…" : "保存为待发布"}</button></header>
                <div className={styles.priceOverviewV2}><article><small>当前生效价格</small><strong>{priceSummary(currentPrice)}</strong><span>V{detail.pricing?.currentVersion?.version ?? "-"} · {formatDateTime(detail.pricing?.currentVersion?.publishedAt)}</span></article><article><small>上游采购成本</small><strong>{costSummary(selectedCost)}</strong><span>{selectedSummary?.currentRoute?.channel?.name ?? "最低可用成本"}</span></article><article><small>默认渠道毛利</small><strong>{currentMargin ? `${formatCurrency(currentMargin.profitCny)} 元 · ${formatMargin(currentMargin.marginPercent)}` : "待计算"}</strong><span>{currentMargin ? `${currentMargin.sellPoints} 积分 = ¥${formatCurrency(currentMargin.sellCny)}，成本 ¥${formatCurrency(currentMargin.costCny)}` : "需要同时具备售价与成本"}</span></article><article><small>根据成本计算的建议价格</small><strong>{priceSummary(detail.pricing?.suggestedPrice ?? null)}</strong><span>仅供运营采用，不会自动改变用户售价</span></article></div>
                <PricingEditor detail={detail} capabilities={capabilities} value={pricing} onChange={setPricing} />
                <div className={styles.pricingPolicyV2}><label><strong>定价方式</strong><select value={pricingMode} onChange={(event) => setPricingMode(event.target.value as "MANUAL" | "MARKUP")}><option value="MANUAL">人工定价</option><option value="MARKUP">按成本给出建议</option></select></label>{pricingMode === "MARKUP" && <label><strong>成本加价倍数</strong><input inputMode="decimal" value={markupMultiplier} onChange={(event) => setMarkupMultiplier(event.target.value)} /><small>1.32 表示售价为成本的 1.32 倍</small></label>}<button type="button" className={styles.ghost} disabled={busy} onClick={() => void savePricingPolicy()}>保存定价策略</button>{detail.pricing?.suggestedPrice && <button type="button" className={styles.ghost} onClick={() => setPricing(cloneObject(detail.pricing?.suggestedPrice))}>采用成本建议</button>}</div>
                {detail.pricing?.pendingPrice && <div className={styles.priceDiffPanel}><header><div><strong>有未发布价格修改</strong><small>当前生效价格不会在发布前改变</small></div><span>V{detail.pricing.currentVersion?.version ?? 0} → V{(detail.pricing.currentVersion?.version ?? 0) + 1}</span></header><div>{pendingDiff.map((row) => <article key={row.key}><span>{row.label}</span><b>{row.before ?? "未设置"} → {row.after ?? "不支持"}</b><small>{typeof row.after === "number" && typeof row.before === "number" ? `${row.after - row.before >= 0 ? "+" : ""}${row.after - row.before} ${row.unit}${row.before ? ` · ${(((row.after - row.before) / row.before) * 100).toFixed(1)}%` : ""}` : row.unit}</small></article>)}</div><footer><button type="button" className={styles.textDanger} onClick={discardPendingPrice}>放弃修改</button><button type="button" disabled={busy} onClick={publishPrice}>发布新价格</button></footer></div>}
              </section>

              <section className={styles.editorCard}>
                <header><div><span>03</span><h4>上游渠道</h4></div><small>成本属于渠道，用户售价属于模型</small></header>
                <div className={styles.routeCards}>{detail.routes.map((route) => {
                  const routeDraft = routeDrafts[route.id] ?? {
                    priority: String(route.priority),
                    costProfile: {},
                    capabilitiesOverride: route.capabilitiesOverride === null
                      ? null
                      : cloneObject(route.capabilitiesOverride),
                    adapterKey: route.adapterKey ?? "",
                    adapterConfig: route.adapterConfig == null ? null : cloneObject(route.adapterConfig),
                    executionMode: imageRouteExecutionMode(route.executionMode),
                    executionConfig: route.executionConfig == null ? null : cloneObject(route.executionConfig),
                  };
                  const isDefault = detail.defaultRouteId === route.id;
                  const effectiveRouteCapabilities = routeDraft.capabilitiesOverride ?? capabilities;
                  const supportsReferenceImages = Boolean(
                    effectiveRouteCapabilities.supportsReferenceImage
                    || effectiveRouteCapabilities.supportsReferenceImages
                    || Number(effectiveRouteCapabilities.maxReferenceImages ?? 0) > 0,
                  );
                  const inferredModality = route.metadata?.inferredModality;
                  const modalityMismatch = (inferredModality === "chat" || inferredModality === "image" || inferredModality === "video" || inferredModality === "audio")
                    && inferredModality !== detail.modality;
                  return <article key={route.id}>
                    <header><div><strong>{route.channel?.name ?? route.provider}</strong><small>上游模型：{route.upstreamModelId}</small>{detail.modality === "image" && <div className={styles.routeProtocolBadges}><code>{route.adapterKey || "LEGACY"}</code><span data-mode={imageRouteExecutionMode(route.executionMode)}>{imageRouteExecutionMode(route.executionMode) === "TASK" ? "异步任务" : imageRouteExecutionMode(route.executionMode) === "DIRECT" ? "直返" : "继承默认"}</span></div>}</div><span data-ok={operationalRoute(route)}>● {routeState(route)}</span></header>
                    {modalityMismatch && <div className={styles.inlineWarning}>同步识别该上游为{modalityLabel[inferredModality]}模型，但当前映射属于{modalityLabel[detail.modality]}模型。系统不会自动迁移；请先解除映射，再到未映射列表重新选择类型与 Canonical 模型。</div>}
                    <dl><div><dt>采购成本</dt><dd>{costSummary(route.costProfile)}</dd></div><div><dt>优先级</dt><dd>{route.priority}</dd></div><div><dt>默认渠道</dt><dd>{isDefault ? "是" : "否"}</dd></div><div><dt>最后同步</dt><dd>{formatDateTime(route.lastSyncedAt)}</dd></div></dl>
                    <details className={styles.routeCostEditor}>
                      <summary>编辑渠道成本与能力</summary>
                      <label><strong>优先级</strong><input type="number" min={0} value={routeDraft.priority} onChange={(event) => setRouteDrafts((current) => ({ ...current, [route.id]: { ...routeDraft, priority: event.target.value } }))} /></label>
                      <CostEditor capabilities={effectiveRouteCapabilities} modality={detail.modality} value={routeDraft.costProfile} onChange={(costProfile) => setRouteDrafts((current) => ({ ...current, [route.id]: { ...routeDraft, costProfile } }))} />
                      {detail.modality === "image" && <ImageAdapterEditor
                        routeId={route.id}
                        upstreamModel={route.upstreamModelId}
                        canonicalModelKey={detail.canonicalModelKey}
                        value={routeDraft}
                        supportsReferenceImages={supportsReferenceImages}
                        onChange={(next) => setRouteDrafts((current) => ({ ...current, [route.id]: next }))}
                      />}
                      {detail.modality === "video" && <VideoAdapterEditor value={routeDraft} onChange={(next) => setRouteDrafts((current) => ({ ...current, [route.id]: next }))} />}
                      <label className={styles.inlineCheck}>
                        <input
                          type="checkbox"
                          checked={routeDraft.capabilitiesOverride === null}
                          onChange={(event) => setRouteDrafts((current) => ({
                            ...current,
                            [route.id]: {
                              ...routeDraft,
                              capabilitiesOverride: event.target.checked
                                ? null
                                : cloneObject(route.capabilitiesOverride ?? withoutChatOverrides(detail.capabilities)),
                            },
                          }))}
                        />
                        继承模型能力
                      </label>
                      {routeDraft.capabilitiesOverride !== null && (
                        <CapabilitiesEditor
                          modality={detail.modality}
                          route
                          inherited={detail.capabilities}
                          value={routeDraft.capabilitiesOverride}
                          onChange={(capabilitiesOverride) => setRouteDrafts((current) => ({
                            ...current,
                            [route.id]: { ...routeDraft, capabilitiesOverride },
                          }))}
                          compact
                        />
                      )}
                      <button type="button" disabled={busy} onClick={() => void saveRoute(route)}>保存渠道设置</button>
                    </details>
                    <footer>{!isDefault && route.enabled && <button type="button" className={styles.ghost} onClick={() => void setDefaultRoute(route)}>设为默认</button>}<button type="button" className={styles.ghost} onClick={() => { setRemapRoute(route); setRemapTarget(""); setRemapQuery(""); }}>更改映射</button><button type="button" className={route.enabled ? styles.textDanger : styles.ghost} onClick={() => void toggleRoute(route, !route.enabled)}>{route.enabled ? "停用" : "启用"}</button><details><summary>更多</summary><div><button type="button" className={styles.textDanger} disabled={!route.channelId} onClick={() => unmapRoute(route)}>解除映射</button><details><summary>高级信息</summary><pre>{formatJson({ routeId: route.id, canonicalModelId: route.canonicalModelId, upstreamModelId: route.upstreamModelId, provider: route.provider, pricingSyncStatus: route.pricingSyncStatus, capabilitiesOverride: route.capabilitiesOverride, adapterKey: route.adapterKey, adapterConfig: route.adapterConfig, executionMode: imageRouteExecutionMode(route.executionMode), executionConfig: route.executionConfig, metadata: route.metadata })}</pre></details></div></details></footer>
                  </article>;
                })}{!detail.routes.length && <div className={styles.noUpstream}><strong>暂无可用上游</strong><p>请从“未映射”页面添加渠道，或继续使用旧版兼容配置。</p></div>}</div>
              </section>

              <section className={styles.editorCard}>
                <header><div><span>04</span><h4>模型能力</h4></div><button type="button" disabled={busy} onClick={() => void saveSettings()}>保存能力</button></header>
                <CapabilitiesEditor modality={detail.modality} value={capabilities} onChange={setCapabilities} />
              </section>
            </div>

            <details className={styles.advancedInfo}><summary>高级信息</summary><div><article><strong>模型内部信息</strong><pre>{formatJson({ id: detail.id, canonicalModelKey: detail.canonicalModelKey, billingType: detail.billingType, routingMode: detail.routingMode, status: detail.status, updatedAt: detail.updatedAt })}</pre></article><article><strong>Capabilities JSON（只读）</strong><pre>{formatJson(capabilities)}</pre></article><article><strong>价格版本历史</strong>{detail.priceVersions.slice(0, 12).map((version) => <span key={version.id}><b>V{version.version}</b><small>{version.source} · {formatDateTime(version.publishedAt)}</small><em>{priceSummary(version.pricing)}</em></span>)}</article></div></details>
          </section>}
        </>
      )}

      {remapRoute && detail && <div className={styles.modalBackdrop} role="presentation"><section className={styles.operationModal} role="dialog" aria-modal="true" aria-labelledby="remap-title"><header><div><span>映射变更</span><h3 id="remap-title">更改上游映射</h3></div><button type="button" aria-label="关闭" onClick={() => setRemapRoute(null)}>×</button></header><div className={styles.mappingSummary}><article><small>当前上游</small><strong>{remapRoute.channel?.name ?? remapRoute.provider}</strong><span>{remapRoute.upstreamModelId}</span></article><b>→</b><article><small>重新映射到</small><strong>{models.find((model) => model.canonicalModelKey === remapTarget)?.displayName ?? "请选择模型"}</strong><span>{modalityLabel[detail.modality]}模型</span></article></div><input type="search" placeholder="搜索同类型模型" value={remapQuery} onChange={(event) => setRemapQuery(event.target.value)} /><div className={styles.remapCandidates}>{models.filter((model) => model.modality === detail.modality && model.canonicalModelKey !== detail.canonicalModelKey && `${model.displayName} ${model.canonicalModelKey}`.toLowerCase().includes(remapQuery.toLowerCase())).map((model) => <label key={model.id} data-selected={remapTarget === model.canonicalModelKey}><input type="radio" name="remap-target" checked={remapTarget === model.canonicalModelKey} onChange={() => setRemapTarget(model.canonicalModelKey)} /><span><strong>{model.displayName}</strong><small>{modalityLabel[model.modality]}模型 · 当前售价 {priceSummary(model.currentPrice)}</small></span></label>)}</div>{remapTarget && <div className={styles.impactNotice}><strong>确认影响</strong><ul><li>上游渠道归属会改变</li><li>Route ID、成本和优先级会保留</li><li>两个模型的用户售价都不会移动</li><li>历史账单和价格快照不会变化</li></ul></div>}<footer><button type="button" className={styles.ghost} onClick={() => setRemapRoute(null)}>取消</button><button type="button" disabled={busy || !remapTarget} onClick={() => void confirmRemap()}>{busy ? "正在更改…" : "确认更改"}</button></footer></section></div>}

      {confirmation && <div className={styles.modalBackdrop} role="presentation"><section className={styles.confirmModal} role="alertdialog" aria-modal="true" aria-labelledby="model-confirm-title" aria-describedby="model-confirm-message"
        onKeyDown={event => { if (event.key === "Escape" && !busy) setConfirmation(null); }}>
        <header><h3 id="model-confirm-title">{confirmation.title}</h3></header><div id="model-confirm-message">{confirmation.message}</div>
        <footer><button type="button" autoFocus className={styles.ghost} disabled={busy} onClick={() => setConfirmation(null)}>取消</button><button type="button" data-danger={confirmation.danger} disabled={busy} onClick={() => void (async () => { await confirmation.action(); setConfirmation(null); })()}>{busy ? "正在处理…" : confirmation.confirmLabel}</button></footer></section></div>}

      {pendingNavigation && <div className={styles.modalBackdrop} role="presentation"><section className={styles.confirmModal} role="alertdialog" aria-modal="true"><header><h3>有未保存的修改</h3></header><div><p>要{pendingNavigation.label}吗？你可以先保存当前修改，或放弃后继续。</p></div><footer className={styles.threeActions}><button type="button" className={styles.ghost} onClick={() => setPendingNavigation(null)}>继续编辑</button><button type="button" className={styles.textDanger} onClick={() => { const action = pendingNavigation.action; if (detail) applyDetail(detail); setPendingNavigation(null); action(); }}>放弃修改</button><button type="button" disabled={busy} onClick={() => void (async () => { if (await saveAllDrafts()) { const action = pendingNavigation.action; setPendingNavigation(null); action(); } })()}>保存后继续</button></footer></section></div>}
    </div>
  );
}
