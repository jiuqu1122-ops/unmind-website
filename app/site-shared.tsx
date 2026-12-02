import Link from "next/link";

export const apiBaseUrl = (
  process.env.NEXT_PUBLIC_API_BASE_URL || "https://api.unmind.art"
).replace(/\/+$/, "");

export const downloadUrl =
  process.env.NEXT_PUBLIC_DOWNLOAD_URL
  || "https://inspirationdrawer-1475663212.cos.ap-singapore.myqcloud.com/downloads/windows/Inspiration-Harness-x64-setup.exe";

export const macosDownloadUrl =
  process.env.NEXT_PUBLIC_MACOS_DOWNLOAD_URL
  || "https://inspirationdrawer-1475663212.cos.ap-singapore.myqcloud.com/downloads/macos/preview/Inspiration-Drawer-macOS-Preview.zip";

export const mobileDownloadUrl =
  process.env.NEXT_PUBLIC_MOBILE_DOWNLOAD_URL
  || `${apiBaseUrl}/v1/mobile/apk`;

// Public, content-versioned COS object: no expiring signature or website proxy.
// Keep the legacy redirect in nginx.conf in sync when replacing this video.
export const tutorialVideoUrl =
  "https://inspirationdrawer-1475663212.cos.ap-singapore.myqcloud.com/website/tutorials/be07f0efa479d062/inspiration-drawer-tutorial.mp4";

export const releaseUrl = "https://github.com/jiuqu1122-ops/inspiration-drawer/releases/latest";

export function LogoMark({ small = false }: { small?: boolean }) {
  return <span className={small ? "logo-mark small" : "logo-mark"} aria-hidden="true" />;
}

const downloads = {
  windows: { url: downloadUrl, label: "Windows 版", detail: "Windows 10 / 11 · x64" },
  macos: { url: macosDownloadUrl, label: "macOS Preview", detail: "macOS 12+ · Apple 芯片" },
  android: { url: mobileDownloadUrl, label: "Android 版", detail: "Android 7+ · 手机与平板" },
};

export function DownloadButton({ compact = false, platform = "windows" }: { compact?: boolean; platform?: keyof typeof downloads }) {
  const { url, label, detail } = downloads[platform];
  return <a className={compact ? `download-link compact${platform === "windows" ? "" : " secondary"}` : "download-link"} href={url} download aria-label={`下载 ${label} · ${detail}`}>
    <span><strong>{compact && "下载 "}{label}</strong>{!compact && <small>{detail}</small>}</span>
    <span className="download-glyph" aria-hidden="true">↓</span>
  </a>;
}

type SiteSection = "home" | "materials" | "notes" | "pin" | "space" | "admin";
const nav = [
  { id: "home", href: "/#workspace", label: "工作台" },
  { id: "rhino", href: "/#rhino", label: "犀牛插件" },
  { id: "tools", href: "/#tools", label: "桌面工具" },
  { id: "space", href: "/space/", label: "灵感空间" },
  { id: "tutorial", href: "/#tutorial", label: "使用教程" },
];

export function SiteHeader({ active = "home" }: { active?: SiteSection }) {
  return <header className="site-header">
    <div className="site-header-inner">
      <Link className="brand" href="/" aria-label="灵感harness 首页"><LogoMark /><strong>灵感<span>harness</span></strong></Link>
      <nav aria-label="主导航">{nav.map(item => <Link key={item.id} href={item.href} aria-current={item.id === active && active !== "home" ? "page" : undefined}>{item.label}</Link>)}</nav>
      <Link className="header-download" href="/#download">下载客户端 <span aria-hidden="true">↓</span></Link>
    </div>
  </header>;
}

export function SiteFooter() {
  return <footer className="site-footer" id="contact">
    <div className="footer-inner">
      <div><Link className="brand" href="/"><LogoMark /><strong>灵感<span>harness</span></strong></Link><p>设计师的一站式harness</p></div>
      <div className="footer-links"><Link href="/space/">灵感空间</Link><a href={releaseUrl}>版本记录</a><Link href="/admin/">管理入口</Link></div>
      <a className="contact-link" href="/contact-wechat-qr.png" target="_blank" rel="noreferrer">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img width="58" height="58" src="/contact-wechat-qr.png" loading="lazy" alt="微信联系二维码" />
        <span><strong>联系我们</strong><small>微信扫码 · 点击放大</small></span>
      </a>
    </div>
  </footer>;
}
