import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  adminUsagePeriodLabel,
  enterpriseAddIssue,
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
  assert.match(admin, /selectedUser\.enterpriseUsername[\s\S]*?<EnterpriseManagement key=\{selectedUser\.id\}/);
  assert.match(panel, /"\/v1\/admin\/users\/" \+ encodeURIComponent\(userId\) \+ "\/enterprise"/);
  for (const action of ["open", "limit", "add"]) assert.ok(panel.includes(`action: "${action}"`));
  assert.doesNotMatch(panel, /action: "(?:create|transfer|select)"/);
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
