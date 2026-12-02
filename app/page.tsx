import Link from "next/link";
import { DownloadButton, SiteFooter, SiteHeader, releaseUrl, tutorialVideoUrl } from "./site-shared";
import { PresentationPreview, WorkspacePreview } from "./workbench-preview";

const tools = [
  { href: "/features/materials/", name: "素材管理", note: "把图片、视频和网页参考收进项目。", icon: "library" },
  { href: "/features/notes/", name: "便签与日程", note: "记下临时想法，为下一次评审设提醒。", icon: "notes" },
  { href: "/features/pin/", name: "截图置顶", note: "把一处细节留在正在工作的窗口旁。", icon: "pin" },
];

export default function Home() {
  return <main id="top">
    <SiteHeader />
    <section id="workspace" className="landing-hero wrap" aria-labelledby="hero-title">
      <div className="hero-intro" id="product">
        <h1 id="hero-title">设计师的<span>一站式harness</span></h1>
        <p className="lead">在项目对话里找参考，打开画布比较方案，用 CMF 工具研究材质，再把设计过程整理成可编辑的演示稿。</p>
        <div className="hero-actions"><DownloadButton compact /><Link className="quiet-link" href="#presentation">看演示稿示例 <span aria-hidden="true">↘</span></Link></div>
        <a className="version-link" href={releaseUrl}>Windows x64 <i /> 查看版本记录 ↗</a>
      </div>
      <WorkspacePreview />
    </section>
    <section id="presentation" className="workspace-section wrap" aria-labelledby="presentation-title">
      <div><h2 id="presentation-title">把调研做成提案</h2><p className="lead">对话里读过的资料可以带进下一轮，来源链接可保存在演讲者备注。生成 PowerPoint 后，在文件卡里就能逐页预览。</p></div>
      <PresentationPreview />
    </section>
    <aside className="release-note wrap" aria-label="桌面版更新">
      <strong>10.0.11 更新</strong><p>在对话中复测自己做的插件。工作区编译出的 Windows EXE 可以从文件卡打开、定位或另存。</p>
      <a href="https://github.com/jiuqu1122-ops/inspiration-drawer/releases/tag/v10.0.11">查看更新说明 ↗</a>
    </aside>
    <section id="tools" className="tools-section"><div className="wrap">
      <h2>创作时，随手可用</h2>
      <div className="tool-links">{tools.map(tool => <Link key={tool.href} href={tool.href}><i aria-hidden="true" className={`tool-icon icon-${tool.icon}`} /><div><h3>{tool.name}</h3><p>{tool.note}</p></div><b aria-hidden="true">↗</b></Link>)}</div>
    </div></section>
    <section className="tutorial-section wrap" id="tutorial" aria-labelledby="tutorial-title">
      <div><p className="section-kicker">使用教程 · 04:42</p><h2 id="tutorial-title">看看画布怎么用</h2><p>跟着一次产品设计操作，从收集参考图，到连接生成节点。你也可以从灵感空间下载社区分享的工作流、预设和提示词。</p>
        <Link className="text-link" href="/space/">浏览灵感空间 ↗</Link></div>
      <video controls playsInline preload="none" poster="/workbench/canvas.webp" aria-label="素材与无限画布操作教程">
        <source src={tutorialVideoUrl} type="video/mp4" /> <a href={tutorialVideoUrl}>打开教程视频</a>
      </video>
    </section>
    <div className="privacy-detail wrap" id="privacy"><details><summary>项目文件存在哪里？聊天有哪些权限？</summary><p>素材库和画布项目保存在本机。使用云端模型时，本轮请求所需的文字、参考图或文件内容会发送给相应服务。桌面会话可选择「仅可查看」「工作区内修改」或「完全权限」，按任务决定可访问的范围。</p></details></div>
    <section id="download" className="download-section"><div className="wrap download-inner"><div><h2>下载灵感harness</h2><p>Windows 桌面版支持项目对话、插件与签名更新。<br />也可按设备选择 Mac 预览版或 Android 移动端。</p></div>
      <div className="download-options"><DownloadButton /><DownloadButton platform="macos" /><DownloadButton platform="android" />
        <p>Mac 预览版适用于 Apple 芯片，首次打开请参照压缩包内的 README。</p></div>
    </div></section>
    <SiteFooter />
  </main>;
}