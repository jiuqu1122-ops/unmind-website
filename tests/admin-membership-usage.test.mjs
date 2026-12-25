import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  adminUsagePeriodLabel,
  enterpriseAddIssue,
  enterpriseCredits,
  enterpriseLedgerLabel,
  membershipQuotasFromFreeQuota,
  membershipQuotaTypeForModality,
} from "../app/admin/admin-model.ts";

test("enterprise admission counts pending seats, including after reducing the limit", () => {
  const company = { seatLimit: 2, members: [
    { joined: true, email: null, username: "operator" },
    { joined: false, email: "invite@example.com" },
  ] };
  assert.match(enterpriseAddIssue(company, "new@example.com"), /名额已满/);
  assert.equal(enterpriseAddIssue(company, " Invite@example.com "), "");
  assert.match(enterpriseAddIssue({ ...company, seatLimit: 1 }, "invite@example.com"), /名额已满/);
  assert.match(enterpriseAddIssue({ seatLimit: 0, members: [] }, "new@example.com"), /名额已满/);
  assert.match(enterpriseAddIssue({ seatLimit: 2, members: [{ joined: true, email: "member@example.com" }] }, "member@example.com"), /已加入/);
});

test("platform admins manage enterprise seats and registered accounts under the selected user", async () => {
  const admin = await readFile(new URL("../app/admin/admin-console.tsx", import.meta.url), "utf8");
  const panel = await readFile(new URL("../app/admin/enterprise-management.tsx", import.meta.url), "utf8");
  assert.match(admin, /<EnterpriseManagement key=\{selectedUser\.id\}[\s\S]*?username=\{selectedUser\.enterpriseUsername\}/);
  assert.match(panel, /"\/v1\/admin\/users\/" \+ encodeURIComponent\(userId\) \+ "\/enterprise"/);
  for (const action of ["open", "limit", "add", "revoke"]) assert.ok(panel.includes(`action: "${action}"`));
  assert.doesNotMatch(panel, /action: "(?:create|transfer|select)"/);
  assert.match(panel, /window\.confirm\([\s\S]*?action: "revoke"/);
  assert.match(panel, /!username && <form/);
  assert.match(panel, /detailButton\(account\.id/);
  assert.match(panel, /member\.joined && detailButton\(member\.id/);
  assert.match(panel, /<EnterpriseLedger key=\{target\.id\}/);
  assert.match(panel, /new URLSearchParams\(\{ memberId: target\.id \}\)/);
  assert.match(panel, /query\.set\("cursor", cursor\)/);
});

test("enterprise ledger shows credit direction and preserves six decimal places", () => {
  assert.equal(enterpriseLedgerLabel({ type: "ADJUSTMENT", amount: "12.000000" }), "分配额度");
  assert.equal(enterpriseLedgerLabel({ type: "ADJUSTMENT", amount: "-0.000001" }), "收回额度");
  assert.equal(enterpriseLedgerLabel({ type: "RESERVE", amount: "-0.8" }), "预留");
  assert.equal(enterpriseLedgerLabel({ type: "CHARGE", amount: "-0.1" }), "消费结算");
  assert.equal(enterpriseLedgerLabel({ type: "RELEASE", amount: "0.7" }), "解除预留");
  assert.equal(enterpriseLedgerLabel({ type: "REFUND", amount: "0.1" }), "退款");
  assert.equal(enterpriseCredits("0.000000"), "0");
  assert.equal(enterpriseCredits("-0.000001"), "-0.000001");
  assert.equal(enterpriseCredits("9999999999999999.100000"), "9999999999999999.1");
  assert.equal(enterpriseCredits("100"), "100");
});

test("normalizes membership quota configuration without binding upstream routes", () => {
  assert.deepEqual(membershipQuotasFromFreeQuota({
    quotas: [{
      type: "IMAGE_COUNT",
      canonicalModelId: "canonical-image-1",
      period: "DAILY",
      limit: 20,
    }],
  }), [{
    type: "IMAGE_COUNT",
    canonicalModelId: "canonical-image-1",
    period: "DAILY",
    limit: 20,
  }]);
  assert.deepEqual(membershipQuotasFromFreeQuota(undefined), []);
  assert.deepEqual(membershipQuotasFromFreeQuota({}), []);
  assert.equal(membershipQuotaTypeForModality("image"), "IMAGE_COUNT");
  assert.equal(membershipQuotaTypeForModality("chat"), "LLM_TOKENS");
  assert.equal(membershipQuotaTypeForModality("video"), null);
});

test("exposes recent usage ranges and submits freeQuota from the membership editor", async () => {
  assert.equal(adminUsagePeriodLabel(1), "今日");
  assert.equal(adminUsagePeriodLabel(7), "最近 7 天");
  assert.equal(adminUsagePeriodLabel(30), "最近 30 天");

  const source = await readFile(new URL("../app/admin/admin-console.tsx", import.meta.url), "utf8");
  assert.match(source, /\/v1\/admin\/usage\?days=\$\{days\}/);
  assert.match(source, /<option value=\{30\}>最近 30 天<\/option>/);
  assert.match(source, /freeQuota,/);
  assert.match(source, /canonicalModelId: model\.id/);
  assert.doesNotMatch(source, /provider.*freeQuota|routeId.*freeQuota|upstreamModel.*freeQuota/);
});
