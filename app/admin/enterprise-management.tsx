"use client";

import { useEffect, useState, type FormEvent } from "react";
import {
  enterpriseAddIssue, enterpriseCredits, enterpriseLedgerLabel, enterpriseExpiryChange,
  enterpriseExpiryInput, enterpriseTermLabel,
  type EnterpriseLedgerEntry, type EnterpriseResponse,
} from "./admin-model";
import styles from "./admin.module.css";

type Request = <T>(path: string, options?: RequestInit) => Promise<T>;
type LedgerPage = { items: EnterpriseLedgerEntry[]; nextCursor: string | null };
type LedgerTarget = { id: string; label: string };

function EnterpriseLedger({ path, target, request }: { path: string; target: LedgerTarget; request: Request }) {
  const [page, setPage] = useState<LedgerPage>();
  const [cursor, setCursor] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const nextCursor = page?.nextCursor;
  const loading = !error && (!page || cursor === nextCursor);
  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ memberId: target.id });
    if (cursor) query.set("cursor", cursor);
    request<LedgerPage>(path + "/ledger?" + query, { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) {
        setPage(prev => cursor && prev ? { ...result, items: [...prev.items, ...result.items] } : result);
      }
    }).catch(reason => {
      if (!controller.signal.aborted) setError(reason instanceof Error ? reason.message : "企业积分明细加载失败");
    });
    return () => controller.abort();
  }, [path, request, target.id, cursor, attempt]);

  return <section className={styles.enterpriseLedger} aria-label="企业积分明细">
    <strong className={styles.sectionTitle}>企业积分明细 · {target.label}</strong>
    <div className={styles.ledgerList}>
      {page?.items.map(entry => <article key={entry.id}>
        <span>
          <strong>{[enterpriseLedgerLabel(entry), entry.model, entry.capability].filter(Boolean).join(" · ")}</strong>
          <small>{new Date(entry.createdAt).toLocaleString("zh-CN")} · 余额 {enterpriseCredits(entry.balanceAfter)} 点</small>
          {entry.requestId && <small>请求编号 {entry.requestId}</small>}
        </span>
        <em data-negative={entry.amount.startsWith("-")}>{entry.amount.startsWith("-") ? "" : "+"}{enterpriseCredits(entry.amount)}</em>
      </article>)}
      {page?.items.length === 0 && <span className={styles.fieldHint}>暂无企业积分明细</span>}
      {loading && <span role="status" className={styles.fieldHint}>正在读取明细…</span>}
      {error && <div role="alert" className={styles.error}>{error}</div>}
      {error ? <button type="button" className={styles.ghost} onClick={() => {
        setError("");
        setAttempt(v => v + 1);
      }}>重试</button> : nextCursor && !loading &&
        <button type="button" className={styles.ghost} onClick={() => setCursor(nextCursor)}>加载更多</button>}
    </div>
  </section>;
}

export function EnterpriseManagement({ userId, username, request, onRevoked }: {
  userId: string;
  username?: string;
  request: Request;
  onRevoked: () => Promise<void>;
}) {
  const path = "/v1/admin/users/" + encodeURIComponent(userId) + "/enterprise";
  const [data, setData] = useState<EnterpriseResponse>();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [limit, setLimit] = useState("");
  const [expiry, setExpiry] = useState("");
  const [permanent, setPermanent] = useState(true);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [opening, setOpening] = useState(false);
  const [target, setTarget] = useState<LedgerTarget>();
  const company = data?.company;
  const archived = data?.archivedCompany;
  const managed = company ?? archived;
  const occupied = company?.members.length ?? 0;
  const validTerm = permanent || !!expiry;
  const editing = !!company && (String(company.seatLimit) !== limit
    || !validTerm || enterpriseExpiryInput(company.expiresAt) !== (permanent ? "" : expiry));
  const addIssue = company && enterpriseAddIssue(company, email);
  const loading = !data && !error;
  function resetForm(current: EnterpriseResponse["company"]) {
    setLimit(current ? String(current.seatLimit) : "");
    setName(current?.name ?? "");
    setExpiry(enterpriseExpiryInput(current?.expiresAt));
    setPermanent(!current?.expiresAt);
  }
  useEffect(() => {
    const controller = new AbortController();
    request<EnterpriseResponse>(path, { signal: controller.signal }).then(result => {
      if (!controller.signal.aborted) {
        setData(result);
        resetForm(result.company ?? result.archivedCompany);
      }
    }).catch(() => { if (!controller.signal.aborted) setError("企业信息加载失败，请刷新重试。"); });
    return () => controller.abort();
  }, [request, path, reload]);

  async function submit(event: FormEvent, add = false) {
    event.preventDefault();
    if (pending || !data || !validTerm || (add && (editing || addIssue))) return;
    setPending(true);
    setMessage("");
    setError("");
    try {
      const term = enterpriseExpiryChange(permanent ? "" : expiry, company);
      const action = add ? { action: "add", email: email.trim() }
        : company ? { action: "limit", seatLimit: Number(limit), ...term }
          : { action: "open", name: name.trim(), seatLimit: Number(limit), ...term };
      const result = await request<Pick<EnterpriseResponse, "company">>(path, { method: "POST", body: JSON.stringify(action) });
      if (!result.company) throw new Error("未获取到企业信息，请刷新后核对。");
      setData({ ...data, company: result.company, archivedCompany: null });
      setOpening(false);
      resetForm(result.company);
      if (add) setEmail("");
      setMessage(add ? "子账号已加入" : company ? "企业设置已更新" : "企业主已开通");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "操作未完成，请重试");
    } finally { setPending(false); }
  }

  function reloadPanel() {
    setOpening(false);
    setData(undefined);
    setTarget(undefined);
    setEmail("");
    setError("");
    setReload(v => v + 1);
  }

  async function revoke() {
    if (!company || pending || !window.confirm("确认撤销「" + company.name + "」的企业主身份？\n\n子账号将停用企业额度，未用积分退回企业主个人钱包，待接受的邀请将取消。保留已加入的成员及历史明细。")) return;
    setPending(true);
    setMessage("");
    setError("");
    try {
      const result = await request<Pick<EnterpriseResponse, "company">>(path, {
        method: "POST", body: JSON.stringify({ action: "revoke" }),
      });
      if (result.company !== null) throw new Error("请刷新后核对企业主状态。");
      reloadPanel();
      setMessage("已撤销企业主，未用积分已退回个人钱包。");
      await onRevoked().catch(() => setMessage("已撤销企业主，请重新打开用户详情查看最新余额。"));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "撤销未完成，请重试。");
    } finally { setPending(false); }
  }

  function detailButton(id: string, label: string) {
    const expanded = target?.id === id;
    return <button type="button" className={styles.ghost} aria-expanded={expanded} disabled={pending}
      onClick={() => setTarget(expanded ? undefined : { id, label })}>{expanded ? "收起明细" : "积分明细"}</button>;
  }

  if (data && !username && !managed && !data.accounts?.length && !opening) {
    return <div className={styles.actionRow}>
      <button type="button" className={styles.ghost} aria-expanded={false} onClick={() => setOpening(true)}>开通企业主</button>
    </div>;
  }

  return <section className={styles.compactForm}>
    <div className={styles.sectionTitle}>{username ? "企业子账号 · " + username : "企业账号"}</div>
    {loading && <div role="status" className={styles.fieldHint}>正在读取企业信息…</div>}
    {data && <>
      {!!data.accounts?.length && <div className={styles.ledgerList}>
        {data.accounts.map(account => <article key={account.id}>
          <span><strong>{account.name}{account.revoked && " · 已撤销"}</strong>
            {!account.revoked && <small>{enterpriseTermLabel(account)}</small>}
            <small>企业可用 {enterpriseCredits(account.availableCredits)} 点 · 预留 {enterpriseCredits(account.reservedCredits)} 点</small>
          </span>
          {detailButton(account.id, account.name)}
        </article>)}
      </div>}
      {username && !data.accounts?.length && <div className={styles.fieldHint}>未找到已加入的企业。</div>}
      {managed && <>
        <div className={styles.sectionTitle}>{managed.name} · {archived ? "已撤销" : "企业主"}</div>
        {!archived && <div className={styles.fieldHint}>{enterpriseTermLabel(managed)}</div>}
        <div className={styles.ledgerList}>
          {managed.members.map(member => {
            const label = member.username || member.email || member.displayName || member.id;
            return <article key={member.id}>
              <span><strong>{label}</strong>
                <small>{member.joined
                  ? "可用 " + enterpriseCredits(member.availableCredits) + " 点 · 预留 " + enterpriseCredits(member.reservedCredits) + " 点"
                  : "等待接受"}</small>
              </span>
              {member.joined && detailButton(member.id, managed.name + " · " + label)}
            </article>;
          })}
        </div>
      </>}
      {target && <EnterpriseLedger key={target.id} target={target} path={path} request={request} />}
      {!username && !managed && !opening && <div className={styles.actionRow}>
        <button type="button" className={styles.ghost} aria-expanded={false} onClick={() => setOpening(true)}>开通企业主</button>
      </div>}
      {!username && (managed || opening) && <form className={styles.compactForm} onSubmit={event => void submit(event)}>
        {!company && <label><strong>企业名称</strong>
          <input required maxLength={64} disabled={pending} value={name} onChange={event => setName(event.target.value)} />
        </label>}
        <label><strong>子账号名额上限</strong>
          <input required type="number" min={0} max={2147483647} step={1} disabled={pending} value={limit}
            onChange={event => setLimit(event.target.value)} />
        </label>
        <div className={styles.fieldHint}>{company
          ? "已占用 " + occupied + " / " + company.seatLimit + "，含直接创建的子账号和待接受的邀请。调低上限会保留已有成员。"
          : archived ? "重新开通会恢复已加入的成员，已退回的积分需重新分配。"
            : "企业主不占名额。设置为 0 时不可新增子账号。"}</div>
        <div className={styles.formGrid}>
          <label><strong>企业有效期</strong>
            <select value={permanent ? "permanent" : "limited"} disabled={pending}
              onChange={event => setPermanent(event.target.value === "permanent")}>
              <option value="permanent">长期有效</option>
              <option value="limited">指定到期时间</option>
            </select>
          </label>
          {!permanent && <label><strong>到期时间（北京时间）</strong>
            <input required type="datetime-local" value={expiry} disabled={pending} max="9999-12-31T23:59"
              onChange={event => setExpiry(event.target.value)} />
          </label>}
        </div>
        <div className={styles.actionRow}>
          {opening && <button type="button" className={styles.ghost} disabled={pending} onClick={() => {
            resetForm(null);
            setError("");
            setOpening(false);
          }}>取消</button>}
          <button disabled={pending || !limit || !validTerm || (company ? !editing : !name.trim())}>{company ? "保存企业设置" : archived ? "重新开通企业主" : "确认开通企业主"}</button>
        </div>
      </form>}
      {company &&
        <form className={styles.compactForm} onSubmit={event => void submit(event, true)}>
          <label><strong>已注册的子账号邮箱</strong>
            <input required type="email" maxLength={254} disabled={pending} value={email} onChange={event => setEmail(event.target.value)} />
          </label>
          <div className={styles.fieldHint}>{editing ? "请先保存企业设置。" : addIssue || "后台添加后直接加入，积分由企业主在客户端分配。"}</div>
          <button disabled={pending || editing || !email.trim() || !!addIssue}>直接添加子账号</button>
        </form>}
    </>}
    {message && <div role="status" className={styles.notice}>{message}</div>}
    {error && <div role="alert" className={styles.error}>{error}</div>}
    <div className={styles.actionRow}>
      <button type="button" className={styles.ghost} disabled={pending || loading} onClick={() => {
        setMessage("");
        reloadPanel();
      }}>刷新企业信息</button>
      {company && <button type="button" className={styles.danger} disabled={pending} onClick={() => void revoke()}>撤销企业主</button>}
    </div>
  </section>;
}
