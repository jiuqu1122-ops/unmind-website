"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";

const slides = [
  { title: "随身音箱", subtitle: "外观设计提案", image: "speaker", alt: "橙色冲孔金属音箱与编织挂绳的外观概念", chapter: "产品外观" },
  { title: "材质与细节", subtitle: "金属 · 橡胶 · 编织绳", image: "material", alt: "橙色冲孔铝板、旋钮与黑色编织绳的材质特写", chapter: "材质研究" },
];

export function PresentationPreview() {
  const [index, setIndex] = useState(0);
  const slide = slides[index];
  return <figure className="preview">
    <figcaption className="preview-top"><span><i className="screen-symbol" aria-hidden="true" /> 随身音箱提案.pptx</span><small>演示稿预览示例</small></figcaption>
    <div className="slide-face">
      <Image unoptimized key={slide.image} src={`/workbench/${slide.image}.webp`} width={1350} height={900} alt={slide.alt} priority={index === 0} sizes="(max-width: 760px) 94vw, 55vw" />
      <div className="slide-copy"><span lang="en">FIELD AUDIO</span><strong>{slide.title}</strong><small>{slide.subtitle}</small></div>
    </div>
    <div className="preview-controls"><span aria-live="polite"><b>{String(index + 1).padStart(2, "0")}</b> / 02 <i /> {slide.chapter}</span><div>
      <button type="button" aria-label="上一页幻灯片" disabled={index === 0} onClick={() => setIndex(index - 1)}>←</button>
      <button type="button" aria-label="下一页幻灯片" disabled={index === slides.length - 1} onClick={() => setIndex(index + 1)}>→</button>
    </div></div>
  </figure>;
}

const modes = [
  { label: "项目对话", title: "把调研接着做成提案", text: "在项目里比较资料、保留来源，再将结论整理成可编辑的 PowerPoint。点开对话中的文件卡，就能逐页预览。", caption: "项目对话 · 操作示例" },
  { label: "无限画布", title: "把参考和生成结果放在一起", text: "在同一张画布上连接图片、文字与生成节点。保留不同方案的来路，再把常用的节点组合保存为工作流。", caption: "无限画布 · 来自公开操作教程" },
  { label: "本地插件", title: "为手头的项目做一个工具", text: "在对话中生成、安装和复测插件。支持 OBJ 导入的插件面板也可读取 STEP 和 Rhino 3DM，并将几何交给面板处理。", caption: "插件实测 · 圆槽箱壳 STEP 导入" },
];

export function WorkspacePreview() {
  const [current, setCurrent] = useState(0);
  const mode = modes[current];
  return <section className="workspace-section wrap" id="workspace" aria-labelledby="workspace-title">
    <div className="work-copy" id="product"><h2 id="workspace-title">你的项目工作台</h2>
      <div className="mode-list" role="group" aria-label="选择工作台功能">{modes.map((m, i) =>
        <button key={m.label} type="button" aria-pressed={current === i} aria-controls="mode-example" onClick={() => setCurrent(i)}>{m.label}</button>)}</div>
      <div className="mode-text" aria-live="polite"><h3>{mode.title}</h3><p>{mode.text}</p></div>
    </div>
    <figure id="mode-example" className="mode-preview"><figcaption><span className="window-lights" aria-hidden="true"><i /><i /><i /></span>{mode.caption}</figcaption>
      {current === 0 ? <div className="chat-example"><div className="chat-request">把随身音箱的外观和材质整理成两页提案。</div>
        <div className="chat-reply"><span className="logo-mark small" aria-hidden="true" /><div>第一页展示整体造型，第二页放大网孔、旋钮和挂绳。<Link href="/#presentation" className="example-file"><i className="screen-symbol" aria-hidden="true" /><span><strong>随身音箱提案.pptx</strong><small>PowerPoint 演示文稿 · 2 页</small></span><b>预览 ↗</b></Link></div></div>
      </div> : <div className={`mode-image mode-${current}`}><Image unoptimized src={`/workbench/${current === 1 ? "canvas" : "cad-panel"}.webp`} width={current === 1 ? 1280 : 1050} height={current === 1 ? 640 : 886} alt={current === 1 ? "产品效果图通过画布节点连接到材质分析和场景图" : "本地插件显示带圆槽的箱壳模型、工艺参数和剖面曲线"} /></div>}
    </figure>
  </section>;
}