"use client";

import Image from "next/image";
import { useState } from "react";

const modes = [
  { label: "项目对话", file: "desktop-chat.png", width: 1818, height: 1317, alt: "灵感harness 桌面端主页，左侧是项目与会话，中间是工作区输入框，下方可打开画布、抽屉和 CMF 工具。", caption: "桌面端 · 对话主页" },
  { label: "无限画布", file: "canvas-fusion.png", width: 2637, height: 1890, alt: "无限画布实机截图，鼠标主体和有机造型参考连到右侧的两个溶图结果。", caption: "无限画布 · 鼠标造型溶图" },
  { label: "素材抽屉", file: "material-drawer.png", width: 2463, height: 1722, alt: "主抽屉的图片视图，左侧列出收纳夹，右侧按缩略图展示产品渲染和人物设计参考。", caption: "素材抽屉 · 图片视图" },
];

const modelDetails = [
  { label: "对话模型", file: "model-menu.png", alt: "对话模型菜单中的 GPT 和 Gemini 选项", size: "380.29% 175.74%", position: "72.93% 59.38%", ratio: "340 / 338" },
  { label: "图像模型", file: "image-model-menu.png", alt: "展开的图像模型列表，Nano Banana Pro 已选中，下方可见 GPT Image 2 和 seedream-5.5 等选项", size: "151.35% 185%", position: "53.68% 20.59%", ratio: "370 / 360" },
];

function ModelSpotlight() {
  const [selected, setSelected] = useState(0);
  const detail = modelDetails[selected];
  const src = `/workbench/${detail.file}`;
  return <aside className="model-lens" aria-label="模型设置放大图">
    <h3>前沿模型随意选择</h3>
    <div className="model-choices" role="group" aria-label="选择放大细节">{modelDetails.map((item, i) =>
      <button key={item.file} type="button" aria-pressed={selected === i} onClick={() => setSelected(i)}>{item.label}</button>)}</div>
    <a href={src} target="_blank" rel="noreferrer" aria-label={`放大查看${detail.label}原图`}>
      <span role="img" aria-label={detail.alt} style={{ aspectRatio: detail.ratio, backgroundImage: `url(${src})`, backgroundSize: detail.size, backgroundPosition: detail.position }} />
    </a>
  </aside>;
}

export function WorkspacePreview() {
  const [current, setCurrent] = useState(0);
  const mode = modes[current];
  const src = `/workbench/${mode.file}`;
  return <div className="workspace-gallery">
    <div className="mode-list" role="group" aria-label="选择软件界面">{modes.map((item, index) =>
      <button key={item.file} type="button" aria-pressed={index === current} aria-controls="workspace-shot" onClick={() => setCurrent(index)}>{item.label}</button>)}</div>
    <figure id="workspace-shot">
      <div className="workspace-image">
      <a className="shot-link" href={src} target="_blank" rel="noreferrer" aria-label={`查看${mode.label}原图（新窗口）`}>
        <Image unoptimized src={src} width={mode.width} height={mode.height} alt={mode.alt} priority={current === 0} />
      </a>
      {current === 0 && <ModelSpotlight />}
      </div>
      <figcaption><span aria-live="polite">{mode.caption}</span><a href={src} target="_blank" rel="noreferrer">查看原图 ↗</a></figcaption>
    </figure>
  </div>;
}
