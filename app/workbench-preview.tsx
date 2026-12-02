"use client";

import Image from "next/image";
import { useState } from "react";

const modes = [
  { label: "项目对话", file: "desktop-chat.png", width: 1818, height: 1317, alt: "灵感harness 桌面端主页，左侧是项目与会话，中间是工作区输入框，下方可打开画布、抽屉和 CMF 工具。", caption: "桌面端 · 对话主页" },
  { label: "无限画布", file: "canvas-fusion.png", width: 2637, height: 1890, alt: "无限画布实机截图，鼠标主体和有机造型参考连到右侧的两个溶图结果。", caption: "无限画布 · 鼠标造型溶图" },
  { label: "素材抽屉", file: "material-drawer.png", width: 2463, height: 1722, alt: "主抽屉的图片视图，左侧列出收纳夹，右侧按缩略图展示产品渲染和人物设计参考。", caption: "素材抽屉 · 图片视图" },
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
