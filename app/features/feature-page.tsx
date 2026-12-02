import Image from "next/image";
import Link from "next/link";
import { DownloadButton, SiteFooter, SiteHeader } from "../site-shared";

export type FeatureKind = "materials" | "notes" | "pin";

const features = {
  materials: {
    name: "素材管理", title: "把散落的素材，收进项目。", intro: "图片、视频、网页和项目文件可以一起归档。回到同一个文件夹，就能接着上次的设计工作。",
    points: [["收进素材库", "为项目建一个文件夹，把选中的参考图和文件集中放进去。"], ["找到需要的参考", "按类型与文件夹浏览，图片和视频都能从缩略图开始查找。"], ["接到画布", "将参考带到画布，与草图、文字和生成结果摆在一起比较。"]],
  },
  notes: {
    name: "便签与日程", title: "随手记下，按时跟进。", intro: "改一处形状、补一张材质图，临时想到的事先放进便签。需要在某天完成时，再把它安排进日程。",
    points: [["捉住一个想法", "在桌面便签里记下文字和图片，保存评审时提到的细节。"], ["给事项定时间", "在日历里安排需要跟进的事项，按日期查看。"], ["从对话安排", "也可以请主对话创建便签或日程，直接留下下一步要做的事。"]],
  },
  pin: {
    name: "截图置顶", title: "让重要参考，留在眼前。", intro: "把屏幕上的局部截下来，悬浮在其他窗口上方。做造型、调颜色时，细节就在手边。",
    points: [["截取需要的局部", "框选参考图的一处细节，把它单独留在桌面。"], ["调整窗口", "缩放参考图或调整透明度，对照当前方案的轮廓和材质。"], ["收回参考图", "结束比对后取消置顶，需要留档的参考可以收入素材库。"]],
  },
};

function Example({ kind }: { kind: FeatureKind }) {
  if (kind === "notes") return <div className="feature-sample note-sample"><div className="sample-bar">项目便签 <span>随身音箱</span></div>
    <div className="note-sheet"><small>评审备忘</small><h3>下一版要看的细节</h3><ul><li>对照网孔与旋钮的比例</li><li>补一张编织绳材质特写</li><li>把两张图放进演示稿</li></ul></div></div>;
  if (kind === "pin") return <div className="feature-sample pin-sample"><Image unoptimized src="/workbench/speaker.webp" alt="随身音箱整体造型参考" width={1350} height={900} /><figure><figcaption>置顶参考 · 局部细节</figcaption><Image unoptimized src="/workbench/material.webp" alt="悬浮参考图中的网孔和旋钮" width={1350} height={900} /></figure></div>;
  return <div className="feature-sample material-sample"><div className="sample-bar">素材库 <span>随身音箱 / 设计参考</span></div><div className="asset-pair">
    {[["speaker", "产品外观"], ["material", "材质细节"]].map(([file, label]) => <figure key={file}><Image unoptimized src={`/workbench/${file}.webp`} alt={label} width={1350} height={900} /><figcaption>{label}</figcaption></figure>)}
  </div></div>;
}

export function FeaturePage({ kind }: { kind: FeatureKind }) {
  const item = features[kind];
  return <main><SiteHeader active={kind} /><section className="feature-intro wrap"><div>
    <Link className="back-link" href="/#tools">← 桌面工具</Link><p className="section-kicker">{item.name}</p><h1>{item.title}</h1><p className="lead">{item.intro}</p><div className="detail-downloads"><DownloadButton compact /><DownloadButton compact platform="macos" /></div></div>
    <figure className="example-figure"><Example kind={kind} /><figcaption>{item.name} · 项目使用示例</figcaption></figure></section>
    <section className="feature-steps wrap"><h2>{item.name}怎么用</h2><div>{item.points.map(([title, detail]) => <article key={title}><h3>{title}</h3><p>{detail}</p></article>)}</div></section>
    <section className="related wrap"><div><h2>更多桌面工具</h2>{(Object.keys(features) as FeatureKind[]).filter(key => key !== kind).map(key => <Link key={key} href={`/features/${key}/`}>{features[key].name} ↗</Link>)}</div><Link href="/#download">查看全部客户端 →</Link></section><SiteFooter /></main>;
}