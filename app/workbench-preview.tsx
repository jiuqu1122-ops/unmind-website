"use client";

import Image from "next/image";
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
      <Image unoptimized key={slide.image} src={`/workbench/${slide.image}.webp`} width={1350} height={900} alt={slide.alt} sizes="(max-width: 760px) 94vw, 55vw" />
      <div className="slide-copy"><span lang="en">FIELD AUDIO</span><strong>{slide.title}</strong><small>{slide.subtitle}</small></div>
    </div>
    <div className="preview-controls"><span aria-live="polite"><b>{String(index + 1).padStart(2, "0")}</b> / 02 <i /> {slide.chapter}</span><div>
      <button type="button" aria-label="上一页幻灯片" disabled={index === 0} onClick={() => setIndex(index - 1)}>←</button>
      <button type="button" aria-label="下一页幻灯片" disabled={index === slides.length - 1} onClick={() => setIndex(index + 1)}>→</button>
    </div></div>
  </figure>;
}

const modes = [
  { label: "项目对话", file: "desktop-chat.png", width: 1818, height: 1317, alt: "灵感harness 桌面端主页：左侧是项目与会话，中间是工作区输入框，下方可打开画布、抽屉、CMF 和插件。", caption: "桌面端 · 对话主页" },
  { label: "无限画布", file: "canvas.webp", width: 1280, height: 640, alt: "无限画布中，产品参考图与材质分析、场景生成节点互相连接。", caption: "无限画布 · 产品设计工作流" },
  { label: "本地插件", file: "cad-panel.webp", width: 1050, height: 886, alt: "吸塑成型插件中导入的 STEP 箱壳模型、参数和剖面曲线。", caption: "插件实测 · STEP 模型导入" },
];

export function WorkspacePreview() {
  const [current, setCurrent] = useState(0);
  const mode = modes[current];
  const src = `/workbench/${mode.file}`;
  return <div className="workspace-gallery">
    <div className="mode-list" role="group" aria-label="选择软件界面">{modes.map((item, index) =>
      <button key={item.file} type="button" aria-pressed={index === current} aria-controls="workspace-shot" onClick={() => setCurrent(index)}>{item.label}</button>)}</div>
    <figure id="workspace-shot">
      <a className="shot-link" href={src} target="_blank" rel="noreferrer" aria-label={`查看${mode.label}原图（新窗口）`}>
        <Image unoptimized src={src} width={mode.width} height={mode.height} alt={mode.alt} priority={current === 0} />
      </a>
      <figcaption><span aria-live="polite">{mode.caption}</span><a href={src} target="_blank" rel="noreferrer">查看原图 ↗</a></figcaption>
    </figure>
  </div>;
}
