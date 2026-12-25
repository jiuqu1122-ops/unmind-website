"use client";

import { useState, type FormEvent } from "react";
import { deductionPreview, enterpriseCredits, type AdminUser } from "./admin-model";
import styles from "./admin.module.css";

type Deduction = {
  wallet: { availableCredits: string };
  ledger: { id: string };
  duplicate: boolean;
};

export function CreditDeduction({ user, disabled, request, attempts, onChanged }: {
  user: AdminUser;
  disabled: boolean;
  request: <T>(path: string, options?: RequestInit) => Promise<T>;
  attempts: Map<string, string>;
  onChanged: () => Promise<void>;
}) {
  const [input, setInput] = useState("");
  const [note, setNote] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const amount = input.trim();
  const reason = note.trim();
  const available = user.wallet?.availableCredits;
  const preview = deductionPreview(available, amount);
  const canSubmit = !disabled && !pending && !preview.issue && !!reason && reason.length <= 200;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit || !available || !preview.balance) return;
    const account = user.enterpriseUsername || user.email || user.displayName || "";
    const key = JSON.stringify([user.id, enterpriseCredits(amount), reason]);
    const retry = attempts.get(key);
    if (!window.confirm([
      retry ? "重试上一笔扣减？已成功的操作不会重复扣减。" : "确认扣减个人积分？",
      account, "用户 ID " + user.id,
      "扣减 " + amount + " 点 · " + reason,
      "个人可用 " + enterpriseCredits(available) + " 点，预计剩余 " + preview.balance + " 点",
    ].filter(Boolean).join("\n"))) return;
    setPending(true);
    setMessage("");
    setError("");
    try {
      // Keep the same ID if the response was lost, even after switching users.
      const operationId = retry || crypto.randomUUID();
      attempts.set(key, operationId);
      const result = await request<Deduction>("/v1/admin/users/" + encodeURIComponent(user.id) + "/credits/deduct", {
        method: "POST", body: JSON.stringify({ amount, reason, operationId }),
      });
      if (!result?.ledger?.id || typeof result.wallet?.availableCredits !== "string") {
        throw new Error("未收到完整扣减结果，请核对流水。");
      }
      attempts.delete(key);
      setInput("");
      setNote("");
      const success = result.duplicate ? "该笔扣减已完成，未重复扣减。" : "已扣减 " + amount + " 点。";
      setMessage(success + "该笔扣减后余额 " + enterpriseCredits(result.wallet.availableCredits) + " 点。");
      await onChanged().catch(() => setMessage(success + "余额刷新失败，请重新打开用户详情核对流水。"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "扣减结果未确认，请核对流水后重试。");
    } finally {
      setPending(false);
    }
  }

  return <form className={styles.compactForm} onSubmit={submit} onChange={() => {
    setMessage("");
    setError("");
  }}>
    <div className={styles.sectionTitle}>扣减个人积分</div>
    <div className={styles.formGrid}>
      <label><strong>扣减金额</strong>
        <input required inputMode="decimal" value={input} disabled={pending} placeholder="最多 6 位小数"
          onChange={event => setInput(event.target.value)} />
      </label>
      <label><strong>扣减原因</strong>
        <input required maxLength={200} value={note} disabled={pending} placeholder="例如，更正误发的积分"
          onChange={event => setNote(event.target.value)} />
      </label>
    </div>
    <div aria-live="polite" className={styles.fieldHint}>
      个人可用 {enterpriseCredits(available ?? "0")} 点，预留积分和企业额度不受影响。
      {amount && (preview.issue || "预计剩余 " + preview.balance + " 点。")}
    </div>
    <button type="submit" className={styles.danger} disabled={!canSubmit}>{pending ? "扣减中…" : "扣减积分"}</button>
    {message && <div role="status" className={styles.notice}>{message}</div>}
    {error && <div role="alert" className={styles.error}>{error}</div>}
  </form>;
}
