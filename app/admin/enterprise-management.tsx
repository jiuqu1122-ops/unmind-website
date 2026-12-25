"use client";

import { useEffect, useState, type FormEvent } from "react";
import { enterpriseAddIssue, type AdminEnterprise } from "./admin-model";
import styles from "./admin.module.css";

type EnterpriseResponse = { company: AdminEnterprise | null };

export function EnterpriseManagement({ userId, request }: {
  userId: string;
  request: <T>(path: string, options?: RequestInit) => Promise<T>;
}) {
  const path = "/v1/admin/users/" + encodeURIComponent(userId) + "/enterprise";
  const [data, setData] = useState<EnterpriseResponse>();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [limit, setLimit] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const company = data?.company;
  const occupied = company?.members.length ?? 0;
  const editing = !!company && String(company.seatLimit) !== limit;
  const addIssue = company && enterpriseAddIssue(company, email);
  const loading = !data && !error;
  useEffect(() => {
    let live = true;
    request<EnterpriseResponse>(path).then(result => {
      if (live) {
        setData(result);
        setLimit(result.company ? String(result.company.seatLimit) : "");
        setMessage("");
      }
    }).catch(() => { if (live) setError("企业信息加载失败，请刷新重试。"); });
    return () => { live = false; };
  }, [request, path, reload]);

  async function submit(event: FormEvent, add = false) {
    event.preventDefault();
    if (pending || !data || (add && (editing || addIssue))) return;
    setPending(true);
    setMessage("");
    setError("");
    try {
      const action = add ? { action: "add", email: email.trim() }
        : company ? { action: "limit", seatLimit: Number(limit) }
          : { action: "open", name: name.trim(), seatLimit: Number(limit) };
      const result = await request<EnterpriseResponse>(path, { method: "POST", body: JSON.stringify(action) });
      if (!result.company) throw new Error("未获取到企业信息，请刷新后核对。");
      setData(result);
      setLimit(String(result.company.seatLimit));
      if (add) setEmail("");
      setMessage(add ? "子账号已加入" : company ? "名额已更新" : "企业主已开通");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "操作未完成，请重试");
    } finally { setPending(false); }
  }

  return <section className={styles.compactForm}>
    <div className={styles.sectionTitle}>企业账号{company && " · " + company.name}</div>
    {loading && <div role="status" className={styles.fieldHint}>正在读取企业信息…</div>}
    {data && <>
      <form className={styles.compactForm} onSubmit={event => void submit(event)}>
        {!company && <label><strong>企业名称</strong>
          <input required maxLength={64} disabled={pending} value={name} onChange={event => setName(event.target.value)} />
        </label>}
        <label><strong>子账号名额上限</strong>
          <input required type="number" min={0} max={2147483647} step={1} disabled={pending} value={limit}
            onChange={event => setLimit(event.target.value)} />
        </label>
        <div className={styles.fieldHint}>{company
          ? "已占用 " + occupied + " / " + company.seatLimit + "，含直接创建的子账号和待接受的邀请。调低上限会保留已有成员。"
          : "企业主不占名额。设置为 0 时不可新增子账号。"}</div>
        <button disabled={pending || !limit || (company ? !editing : !name.trim())}>{company ? "保存名额上限" : "开通企业主"}</button>
      </form>
      {company && <>
        <form className={styles.compactForm} onSubmit={event => void submit(event, true)}>
          <label><strong>已注册的子账号邮箱</strong>
            <input required type="email" maxLength={254} disabled={pending} value={email} onChange={event => setEmail(event.target.value)} />
          </label>
          <div className={styles.fieldHint}>{editing ? "请先保存名额上限。" : addIssue || "后台添加后直接加入，积分由企业主在客户端分配。"}</div>
          <button disabled={pending || editing || !email.trim() || !!addIssue}>直接添加子账号</button>
        </form>
        <div className={styles.ledgerList}>
          {company.members.map(member => <article key={member.id}>
            <span>{member.username || member.email || member.id}</span>
            <small>{member.joined ? "可用 " + member.availableCredits.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, "") + " 点" : "等待接受"}</small>
          </article>)}
        </div>
      </>}
    </>}
    {message && <div role="status" className={styles.notice}>{message}</div>}
    {error && <div role="alert" className={styles.error}>{error}</div>}
    <button type="button" className={styles.ghost} disabled={pending || loading} onClick={() => {
      setData(undefined);
      setError("");
      setMessage("");
      setReload(v => v + 1);
    }}>刷新企业信息</button>
  </section>;
}
