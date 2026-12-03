import Link from "next/link";
import { DownloadButton, SiteFooter, SiteHeader, releaseUrl, demoVideoUrl } from "./site-shared";
import { WorkspacePreview } from "./workbench-preview";
import { CanvasFusion } from "./canvas-fusion";
import { RhinoShowcase } from "./rhino-showcase";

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
        <div className="hero-actions">
          <DownloadButton compact />
          <div className="hero-case-links">
            <Link className="quiet-link" href="#canvas-fusion">ID演化 <span aria-hidden="true">↘</span></Link>
            <Link className="quiet-link" href="#rhino">AI建模 <span aria-hidden="true">↘</span></Link>
          </div>
        </div>
        <a className="version-link" href={releaseUrl}>Windows x64 <i /> 查看版本记录 ↗</a>
      </div>
      <WorkspacePreview />
    </section>
    <CanvasFusion />
    <RhinoShowcase />
    <aside className="release-note wrap" aria-label="桌面版更新">
      <strong>10.0.11 更新</strong><p>工作区编译出的 Windows EXE 可以从对话中的文件卡打开、定位或另存。</p>
      <a href="https://github.com/jiuqu1122-ops/inspiration-drawer/releases/tag/v10.0.11">查看更新说明 ↗</a>
    </aside>
    <section id="tools" className="tools-section"><div className="wrap">
      <h2>创作时，随手可用</h2>
      <div className="tool-links">{tools.map(tool => <Link key={tool.href} href={tool.href}><i aria-hidden="true" className={`tool-icon icon-${tool.icon}`} /><div><h3>{tool.name}</h3><p>{tool.note}</p></div><b aria-hidden="true">↗</b></Link>)}</div>
    </div></section>
    <section className="tutorial-section wrap" id="tutorial" aria-labelledby="tutorial-title">
      <div><p className="section-kicker">产品演示 · 01:10</p><h2 id="tutorial-title">从概念出图到三维建模</h2><p>在无限画布里融合风格、生成效果图，再从项目对话调用 Blender 和 Rhino 9 建模。</p>
        <Link className="text-link" href="/space/">浏览灵感空间 ↗</Link></div>
      <video controls playsInline preload="none" poster="/workbench/harness-demo-poster.webp" aria-label="灵感 Harness 产品演示">
        <source src={demoVideoUrl} type="video/mp4" /> <a href={demoVideoUrl}>打开产品演示视频</a>
      </video>
    </section>
    <div className="privacy-detail wrap" id="privacy"><details><summary>项目文件存在哪里？聊天有哪些权限？</summary><p>素材库和画布项目保存在本机。使用云端模型时，本轮请求所需的文字、参考图或文件内容会发送给相应服务。桌面会话可选择「仅可查看」「工作区内修改」或「完全权限」，按任务决定可访问的范围。</p></details></div>
    <section id="download" className="download-section"><div className="wrap download-inner"><div><h2>下载灵感harness</h2><p>在 Windows 桌面版中使用项目对话、无限画布和素材抽屉。<br />也可按设备选择 Mac 预览版或 Android 移动端。</p></div>
      <div className="download-options"><DownloadButton /><DownloadButton platform="macos" /><DownloadButton platform="android" />
        <p>Mac 预览版适用于 Apple 芯片，首次打开请参照压缩包内的 README。</p></div>
    </div></section>
    <SiteFooter />
  </main>;
}
