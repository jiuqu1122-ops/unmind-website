"use client";

import Image from "next/image";
import { useState } from "react";

const examples = [
  { title: "AI 建模", description: "以画布里的参考图为依据，在 Rhino 里建立机身、前面板与散热槽。", file: "rhino-modeling.png", width: 2516, height: 1280, alt: "Rhino 四视图中的桌面设备模型，右侧插件对话显示建模参考图和工具执行记录" },
  { title: "画布联动", description: "在 Rhino 里选择对象，带上当前视图和画布参考图继续对话。", file: "rhino-panel.png", width: 1310, height: 1764, alt: "已连接灵感抽屉的 Rhino 插件面板，包含当前选择、画布工具和模型设置" },
  { title: "AI 渲染", description: "沿用模型的视角和材质分区，把手机外壳的线框转成棚拍效果图。", file: "rhino-rendering.png", width: 1398, height: 1280, alt: "左侧为选中的手机模型，右侧插件对话中显示生成的玻璃与金属材质渲染图" },
];

export function RhinoShowcase() {
  const [selected, setSelected] = useState(0);
  const example = examples[selected];
  const src = `/workbench/${example.file}`;
  return <section id="rhino" className="rhino-section wrap" aria-labelledby="rhino-heading">
    <div className="rhino-intro">
      <h2 id="rhino-heading">犀牛 AI 建模插件</h2>
      <p className="lead">在 Rhino 和灵感画布之间，把参考图变成模型，再探索不同的渲染效果。</p>
    </div>
    <div className="rhino-spread">
      <div className="rhino-choices" role="group" aria-label="选择 Rhino 实机案例">
        {examples.map((item, index) => <button type="button" key={item.file} aria-pressed={selected === index} aria-controls="rhino-example" onClick={() => setSelected(index)}>
          <strong>{item.title}</strong><span>{item.description}</span>
        </button>)}
      </div>
      <figure id="rhino-example">
        <a className="rhino-shot" href={src} target="_blank" rel="noreferrer" aria-label={`查看${example.title}实机原图`}>
          <Image unoptimized src={src} width={example.width} height={example.height} alt={example.alt} />
        </a>
        <figcaption><span aria-live="polite">Rhino 实机 · {example.title}</span><a href={src} target="_blank" rel="noreferrer">查看原图 ↗</a></figcaption>
      </figure>
    </div>
  </section>;
}
