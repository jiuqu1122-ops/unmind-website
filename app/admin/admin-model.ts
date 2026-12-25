export type AdminOverview = {
  users: { total: number; active: number };
  licenses: { active: number };
  credits: {
    available: string;
    reserved: string;
    lifetimeGranted: string;
    lifetimeConsumed: string;
  };
};

export type Wallet = {
  availableCredits: string;
  reservedCredits: string;
  lifetimeGranted: string;
  lifetimeConsumed: string;
};

export type AdminLicense = {
  id: string;
  customer: string | null;
  machineId: string;
  edition: string;
  expiresAt: string;
  status: string;
};

export type AdminLedgerEntry = {
  id: string;
  type: string;
  amount: string;
  balanceAfter: string;
  description: string | null;
  createdAt: string;
};

export type AdminUser = {
  id: string;
  email: string | null;
  enterpriseUsername?: string;
  displayName: string | null;
  entitlementExpiresAt: string | null;
  entitlementEdition: string;
  status: string;
  wallet: Wallet | null;
  license?: AdminLicense | null;
  membership?: { id: string; status: string; startsAt: string; expiresAt: string; plan: { id: string; code: string; name: string } } | null;
  referral?: { inviteCode: string } | null;
  updatedAt: string;
};

export type AdminUserDetail = AdminUser & {
  licenses: AdminLicense[];
  ledger: AdminLedgerEntry[];
};

type EnterpriseTerm = {
  expiresAt: string | null;
  expired: boolean;
};

export type AdminEnterprise = EnterpriseTerm & {
  name: string;
  seatLimit: number;
  members: (EnterpriseMember & { joined: boolean })[];
};

type EnterpriseMember = {
  id: string;
  email: string | null;
  displayName: string | null;
  username?: string;
  availableCredits: string;
  reservedCredits: string;
};

export type EnterpriseResponse = {
  company: AdminEnterprise | null;
  archivedCompany: AdminEnterprise | null;
  accounts: (EnterpriseMember & EnterpriseTerm & { name: string; revoked: boolean })[];
};

export type EnterpriseLedgerEntry = Omit<AdminLedgerEntry, "description"> & {
  requestId: string | null;
  model?: string;
  capability?: string;
};

export function enterpriseLedgerLabel({ type, amount }: Pick<EnterpriseLedgerEntry, "type" | "amount">) {
  switch (type) {
    case "ADJUSTMENT": return amount.startsWith("-") ? "收回额度" : "分配额度";
    case "RESERVE": return "预留";
    case "RELEASE": return "解除预留";
    case "CHARGE": return "消费结算";
    case "REFUND": return "退款";
    default: return type;
  }
}

export function enterpriseCredits(value: string) {
  return value.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "");
}

// The admin date picker uses Beijing time even on machines in other time zones.
export function enterpriseExpiryInput(value?: string | null) {
  if (!value) return "";
  return new Date(Date.parse(value) + 8 * 60 * 60 * 1000).toISOString().slice(0, 16);
}

export function enterpriseTermLabel({ expiresAt, expired }: EnterpriseTerm) {
  if (!expiresAt) return "长期有效";
  return (expired ? "已到期 · " : "有效至 ") + enterpriseExpiryInput(expiresAt).replace("T", " ") + "（北京时间）";
}

export function enterpriseExpiryChange(value: string, company?: AdminEnterprise | null) {
  // Omit unchanged dates, preserving seconds and any concurrent renewal.
  if (company && enterpriseExpiryInput(company.expiresAt) === value) return {};
  return { expiresAt: value ? new Date(value + "+08:00").toISOString() : null };
}

export function deductionPreview(available: string | undefined, amount: string) {
  if (!available || !/^\d{1,18}(?:\.\d{1,6})?$/.test(available)) return { issue: "请刷新个人钱包余额。" };
  if (!/^(?:0|[1-9]\d{0,15})(?:\.\d{1,6})?$/.test(amount)) {
    return { issue: "请输入正数，整数最多 16 位，小数最多 6 位。" };
  }
  const units = (value: string) => {
    const [whole, fraction = ""] = value.split(".");
    return BigInt(whole + fraction.padEnd(6, "0"));
  };
  const deduction = units(amount);
  if (!deduction) return { issue: "扣减积分必须大于零。" };
  const remaining = units(available) - deduction;
  if (remaining < 0n) return { issue: "扣减金额超过个人可用积分。" };
  const digits = remaining.toString().padStart(7, "0");
  return { balance: enterpriseCredits(digits.slice(0, -6) + "." + digits.slice(-6)) };
}

export function enterpriseAddIssue(company: AdminEnterprise, email: string) {
  if (company.expired) return "企业已到期，请先续期。";
  const address = email.trim().toLowerCase();
  const member = address && company.members.find(item => item.email?.toLowerCase() === address);
  if (member && member.joined) return "该账号已加入企业。";
  // Pending invitations reserve a seat. Confirming one only checks joined
  // accounts, as an administrator may have lowered the limit since the invite.
  const occupied = member ? company.members.filter(item => item.joined).length : company.members.length;
  return occupied >= company.seatLimit ? "名额已满，请先调整上限。" : "";
}

export type RedemptionCode = {
  id: string;
  codeHint: string;
  credits: string;
  maxRedemptions: number;
  redeemedCount: number;
  status: string;
  note: string | null;
  expiresAt: string | null;
  createdAt: string;
};

export type ReviewShare = {
  id: string;
  kind: "NODE_PRESET" | "WORKFLOW" | "PROMPT" | "AGENT";
  status: "PENDING" | "PUBLISHED" | "REJECTED";
  title: string;
  description: string | null;
  authorName: string;
  tags: string[];
  prompt: string | null;
  agentMarkdown?: string | null;
  createdAt: string;
  previews: Array<{ id: string; url: string }>;
};

export type AdminProviderKind = "NEW_API" | "OPENAI_COMPATIBLE" | "XAIS" | "MIKOTO" | "BIGMODEL" | "MINIMAX" | "USELG" | "VOLCENGINE_ARK";
export type AdminProviderCapability =
  | "LLM"
  | "VISION"
  | "IMAGE"
  | "IMAGE_NANO_BANANA"
  | "IMAGE_NANO_BANANA_2"
  | "IMAGE_NANO_BANANA_PRO_FAST"
  | "IMAGE_NANO_BANANA_2_FAST"
  | "IMAGE_NANO_BANANA_DUAL_2K"
  | "IMAGE_NANO_BANANA_PRO_1K"
  | "IMAGE_GPT"
  | "IMAGE_GPT_1K"
  | "IMAGE_GROK"
  | "VIDEO"
  | "VIDEO_MINIMAX";

export type AdminProvider = {
  id: string;
  name: string;
  kind: AdminProviderKind;
  enabled: boolean;
  priority: number;
  baseUrl: string;
  defaultModel: string | null;
  allowInsecureHttp: boolean;
  apiKeyConfigured: boolean;
  apiKeyLast4: string;
  capabilities: AdminProviderCapability[];
  lastTestStatus: string | null;
  lastTestMessage: string | null;
  lastTestModelCount: number | null;
  lastTestedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ProviderBalance = {
  available: boolean;
  endpoint: string;
  totalGranted: string | null;
  totalUsed: string | null;
  totalAvailable: string | null;
  unlimited: boolean;
  currency: string | null;
  display: string;
};

export type AdminImageModelPrice = {
  model: string;
  credits1k?: string;
  credits2k: string;
  credits4k: string;
};

export type AdminVideoModelPrice = {
  model: string;
  credits: string;
  creditsPerSecond?: string;
  creditsPerVideo?: string;
  creditsByDuration?: Record<string, string>;
  creditsByResolution?: Record<string, string>;
  creditsByCount?: Record<string, string>;
  includedReferenceImages?: number;
  creditsPerExtraReferenceImage?: string;
  creditsPerReferenceVideoSecond?: string;
  referenceVideoCreditsByResolution?: Record<string, string>;
};

export type AdminAiPricing = {
  agentRequestCredits: string;
  inspirationAnalysisCredits: string;
  canvasTextAgentCredits: string;
  imageDefaultCredits: string;
  videoDefaultCredits: string;
  imageModels: AdminImageModelPrice[];
  videoModels: AdminVideoModelPrice[];
  updatedAt: string | null;
};

export type AdminChatTokenRates = {
  inputCreditsPerMillion: string;
  outputCreditsPerMillion: string;
  cachedInputCreditsPerMillion: string;
  cacheWriteCreditsPerMillion: string;
};

export type AdminChatTokenModelPrice = {
  model: string;
  billingMode: "token";
  contextThresholdTokens: number;
  standard: AdminChatTokenRates;
  extended: AdminChatTokenRates;
};

export type AdminChatRequestModelPrice = {
  model: string;
  billingMode: "request";
  creditsPerRequest: string;
};

export type AdminChatModelPrice = AdminChatTokenModelPrice | AdminChatRequestModelPrice;

export type AdminChatPricing = {
  models: AdminChatModelPrice[];
  updatedAt: string | null;
};

export type ProviderDraft = {
  id: string | null;
  kind: AdminProviderKind;
  name: string;
  priority: number;
  baseUrl: string;
  defaultModel: string;
  allowInsecureHttp: boolean;
  apiKey: string;
  headersText: string;
  replaceHeaders: boolean;
  capabilities: AdminProviderCapability[];
  enabled: boolean;
};

export type VideoPricingDraft = {
  creditsPerSecond: string;
  creditsPerVideo: string;
  creditsByDuration: string;
  creditsByResolution: string;
  creditsByCount: string;
  includedReferenceImages: string;
  creditsPerExtraReferenceImage: string;
  creditsPerReferenceVideoSecond: string;
  referenceVideoCreditsByResolution: string;
};

export const providerMeta: Record<AdminProviderKind, {
  label: string;
  defaultName: string;
  defaultBaseUrl: string;
  placeholder: string;
}> = {
  NEW_API: {
    label: "NewAPI",
    defaultName: "NewAPI 主渠道",
    defaultBaseUrl: "",
    placeholder: "https://your-new-api.example.com",
  },
  OPENAI_COMPATIBLE: {
    label: "OpenAI Compatible",
    defaultName: "OpenAI Compatible Channel",
    defaultBaseUrl: "",
    placeholder: "https://your-provider.example.com/v1",
  },
  XAIS: {
    label: "XAIS",
    defaultName: "XAIS / DCHAI 主渠道",
    defaultBaseUrl: "https://xais.dchai.cn",
    placeholder: "https://xais.dchai.cn",
  },
  MIKOTO: {
    label: "Mikoto",
    defaultName: "Mikoto 主渠道",
    defaultBaseUrl: "https://api.mikoto.vip",
    placeholder: "https://api.mikoto.vip",
  },
  BIGMODEL: {
    label: "Bigmodel",
    defaultName: "Bigmodel 主渠道",
    defaultBaseUrl: "",
    placeholder: "https://your-bigmodel.example.com",
  },
  MINIMAX: {
    label: "MiniMax",
    defaultName: "MiniMax H3 视频渠道",
    defaultBaseUrl: "https://metaso.cn",
    placeholder: "https://metaso.cn",
  },
  USELG: {
    label: "USELG",
    defaultName: "uselg",
    defaultBaseUrl: "https://api.uselg.top/v1",
    placeholder: "https://api.uselg.top/v1",
  },
  VOLCENGINE_ARK: {
    label: "火山方舟",
    defaultName: "火山方舟",
    defaultBaseUrl: "",
    placeholder: "https://ark.cn-beijing.volces.com/api/v3",
  },
};

export const providerKinds = (Object.keys(providerMeta) as AdminProviderKind[]);

const defaultProviderModel = (kind: AdminProviderKind) => {
  if (kind === "MINIMAX") return "MiniMax-H3";
  if (kind === "USELG") return "gpt-image-2";
  return "";
};

const defaultProviderCapabilities = (kind: AdminProviderKind): AdminProviderCapability[] => {
  if (kind === "MINIMAX") return ["VIDEO_MINIMAX"];
  if (kind === "USELG" || kind === "BIGMODEL" || kind === "VOLCENGINE_ARK") return ["IMAGE"];
  if (kind === "OPENAI_COMPATIBLE") return ["LLM", "IMAGE"];
  return ["LLM"];
};

export type AdminTodayUsageCounts = {
  imageRequests: number;
  imageCount: string;
  tokenRequests: number;
  tokenRequestsWithUsage: number;
  tokenRequestsWithoutUsage: number;
  inputTokens: string;
  cachedInputTokens: string;
  cacheWriteTokens: string;
  outputTokens: string;
  totalTokens: string;
  imageModels: AdminTodayUsageImageModel[];
};

export type AdminTodayUsageImageModel = {
  key: string;
  displayName: string;
  imageRequests: number;
  imageCount: string;
};

export type AdminTodayUsage = {
  date: string;
  days: number;
  startDate: string;
  endDate: string;
  timeZone: string;
  range: { start: string; end: string };
  generatedAt: string;
  totals: AdminTodayUsageCounts & { activeUsers: number };
  items: Array<AdminTodayUsageCounts & {
    userId: string;
    email: string | null;
    displayName: string | null;
    status: string;
  }>;
};

export type AdminMembershipQuotaType = "IMAGE_COUNT" | "LLM_TOKENS";
export type AdminMembershipQuotaPeriod = "DAILY" | "MONTHLY";

export type AdminMembershipQuota = {
  type: AdminMembershipQuotaType;
  canonicalModelId: string;
  period: AdminMembershipQuotaPeriod;
  limit: number;
};

export const membershipQuotaTypeForModality = (modality: string): AdminMembershipQuotaType | null => {
  if (modality === "image") return "IMAGE_COUNT";
  if (modality === "chat") return "LLM_TOKENS";
  return null;
};

export const membershipQuotasFromFreeQuota = (value: unknown): AdminMembershipQuota[] => {
  const root = value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
  const candidates = Array.isArray(value)
    ? value
    : Array.isArray(root?.quotas)
      ? root.quotas
      : [];
  const seen = new Set<string>();
  return candidates.flatMap((candidate) => {
    if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) return [];
    const quota = candidate as Record<string, unknown>;
    const type = quota.type;
    const canonicalModelId = typeof quota.canonicalModelId === "string"
      ? quota.canonicalModelId.trim()
      : "";
    const period = quota.period;
    const limit = typeof quota.limit === "string" ? Number(quota.limit.trim()) : quota.limit;
    if ((type !== "IMAGE_COUNT" && type !== "LLM_TOKENS")
      || (period !== "DAILY" && period !== "MONTHLY")
      || !canonicalModelId
      || typeof limit !== "number"
      || !Number.isSafeInteger(limit)
      || limit <= 0) return [];
    const key = `${type}:${canonicalModelId}:${period}`;
    if (seen.has(key)) return [];
    seen.add(key);
    return [{ type, canonicalModelId, period, limit }];
  });
};

export const adminUsagePeriodLabel = (days: number) => {
  if (days === 1) return "今日";
  return `最近 ${days} 天`;
};

export const newProviderDraft = (kind: AdminProviderKind = "NEW_API"): ProviderDraft => ({
  id: null,
  kind,
  name: providerMeta[kind].defaultName,
  priority: 100,
  baseUrl: providerMeta[kind].defaultBaseUrl,
  defaultModel: defaultProviderModel(kind),
  allowInsecureHttp: false,
  apiKey: "",
  headersText: "{}",
  replaceHeaders: true,
  capabilities: defaultProviderCapabilities(kind),
  enabled: true,
});

export const providerToDraft = (provider: AdminProvider): ProviderDraft => {
  return {
    id: provider.id,
    kind: provider.kind,
    name: provider.name,
    priority: provider.priority ?? 100,
    baseUrl: provider.baseUrl,
    defaultModel: provider.defaultModel || "",
    allowInsecureHttp: provider.allowInsecureHttp,
    apiKey: "",
    headersText: "{}",
    replaceHeaders: false,
    capabilities: [...provider.capabilities],
    enabled: provider.enabled,
  };
};

const modelToken = (model: string) => model.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");

const canonicalImageModel = (model: string) => {
  const token = modelToken(model);
  if (token.includes("nanobananaprofast")) return "nano-banana-pro-fast";
  if (token.includes("nanobanana2fast")) return "nano-banana-2-fast";
  if (token.includes("nanobananapro") || token.includes("xaisnanopro") || token.includes("gemini3proimage")) return "nano-banana-pro";
  if (token.includes("nanobanana2") || token.includes("xaisnano2") || token.includes("gemini31flashimage")) return "nano-banana-2";
  if (token.includes("gptimage2") || token.includes("image2") || token.includes("img2")) return "image2";
  return model.trim();
};

const canonicalVideoModel = (model: string) => {
  const token = modelToken(model);
  if (token === "sourcemix20" || token === "seedance20") return "seedance2";
  if (token === "sourcemix20fast" || token === "seedance20fast") return "seedance2fast";
  return model.trim();
};

const knownImageModels = [
  "nano-banana-pro",
  "nano-banana-pro-fast",
  "nano-banana-2",
  "nano-banana-2-fast",
  "image2",
] as const;

const supportsAdminImageOneK = (model: string) => {
  const token = modelToken(model);
  return token === "nanobananapro" || token === "image2";
};
const knownVideoModels = [
  "seedance2",
  "seedance2fast",
  "kling-video",
  "kling-omni-video",
  "MiniMax-H3",
  "sora-2",
  "veo-3.1",
  "veo-3.1-fast",
] as const;

export const normalizePricing = (pricing: AdminAiPricing): AdminAiPricing => {
  const imageMap = new Map(pricing.imageModels.map((item) => [modelToken(canonicalImageModel(item.model)), item]));
  const imageModels = knownImageModels.map((model) => {
    const existing = imageMap.get(modelToken(model));
    if (existing) return { ...existing, model };
    return {
      model,
      ...(supportsAdminImageOneK(model) ? { credits1k: pricing.imageDefaultCredits } : {}),
      credits2k: pricing.imageDefaultCredits,
      credits4k: pricing.imageDefaultCredits,
    };
  });

  const videoMap = new Map<string, AdminVideoModelPrice>();
  pricing.videoModels.forEach((item) => {
    const model = canonicalVideoModel(item.model);
    const token = modelToken(model);
    if (knownVideoModels.some((known) => modelToken(known) === token) && !videoMap.has(token)) {
      videoMap.set(token, { ...item, model });
    }
  });
  const videoModels = knownVideoModels.map((model) => (
    videoMap.get(modelToken(model)) || { model, credits: pricing.videoDefaultCredits }
  ));
  return {
    ...pricing,
    canvasTextAgentCredits: pricing.canvasTextAgentCredits ?? "1",
    imageModels,
    videoModels,
  };
};

export type AdminMembershipPlan = {
  id: string;
  code: string;
  name: string;
  description: string | null;
  active: boolean;
  memberCount: number;
  versions: Array<{ id: string; version: number; prices: Record<string, unknown>; freeQuota: Record<string, unknown> | null; publishedAt: string }>;
};

export type AdminReferralRule = {
  id: string;
  eventType: string;
  inviterCredits: string;
  inviteeCredits: string;
  minRecharge: string | null;
  active: boolean;
};

export const videoPricingDraft = (item: Partial<AdminVideoModelPrice> = {}): VideoPricingDraft => ({
  creditsPerSecond: item.creditsPerSecond ?? "",
  creditsPerVideo: item.creditsPerVideo ?? "",
  creditsByDuration: item.creditsByDuration ? JSON.stringify(item.creditsByDuration) : "",
  creditsByResolution: item.creditsByResolution ? JSON.stringify(item.creditsByResolution) : "",
  creditsByCount: item.creditsByCount ? JSON.stringify(item.creditsByCount) : "",
  includedReferenceImages: item.includedReferenceImages === undefined ? "" : String(item.includedReferenceImages),
  creditsPerExtraReferenceImage: item.creditsPerExtraReferenceImage ?? "",
  creditsPerReferenceVideoSecond: item.creditsPerReferenceVideoSecond ?? "",
  referenceVideoCreditsByResolution: item.referenceVideoCreditsByResolution
    ? JSON.stringify(item.referenceVideoCreditsByResolution)
    : "",
});

export const pricingLabel = (model: string) => {
  const token = modelToken(model);
  if (token === "seedance2" || token === "seedance20" || token === "sourcemix20") return "Seedance 2.0";
  if (token === "seedance2fast" || token === "seedance20fast" || token === "sourcemix20fast") return "Seedance Fast";
  if (token === "klingvideo") return "Kling Video";
  if (token === "klingomnivideo") return "Kling Omni Video";
  if (token === "minimaxh3") return "MiniMax H3";
  if (token === "nanobananaprofast") return "Nano Banana Pro（稳定高速）";
  if (token === "nanobanana2fast") return "Nano Banana 2（稳定高速）";
  if (token.includes("nanobananapro")) return "Nano Banana Pro";
  if (token.includes("nanobanana2")) return "Nano Banana 2";
  if (token.includes("image2") || token.includes("gptimage2")) return "GPT Image 2";
  return model.trim() || "未命名模型";
};
