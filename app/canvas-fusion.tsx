import Image from "next/image";

const capture = "/workbench/canvas-fusion.png";
const captureWidth = 2637;
const captureHeight = 1890;

// Pixel bounds of the two inputs in the desktop capture.
const regions = {
  product: { x: 758, y: 1169, width: 316, height: 660, alt: "黑色鼠标，带中央滚轮和蓝色灯带" },
  reference: { x: 240, y: 706, width: 230, height: 336, alt: "银黑色有机骨架，边缘透出橙色高光" },
};

function CanvasDetail({ region }: { region: keyof typeof regions }) {
  const { x, y, width, height, alt } = regions[region];
  return <span role="img" aria-label={alt} className="fusion-detail" style={{
    aspectRatio: `${width} / ${height}`,
    backgroundImage: `url(${capture})`,
    backgroundSize: `${captureWidth / width * 100}% ${captureHeight / height * 100}%`,
    backgroundPosition: `${x / (captureWidth - width) * 100}% ${y / (captureHeight - height) * 100}%`,
  }} />;
}

export function CanvasFusion() {
  return <section id="canvas-fusion" className="fusion-section wrap" aria-labelledby="fusion-title">
    <header className="fusion-intro">
      <div><p className="section-kicker">无限画布 · 溶图</p><h2 id="fusion-title">把有机镂空融进鼠标外壳</h2></div>
      <p className="lead">鼠标原图提供按键和滚轮的位置，参考图提供镂空轮廓与橙色高光。把两张图接进溶图节点，就能在画布上并排比较生成的方案。</p>
    </header>
    <div className="fusion-spread">
      <div className="fusion-study">
        <div className="fusion-inputs">
          <figure><div className="fusion-swatch"><CanvasDetail region="product" /></div><figcaption>产品主体图</figcaption></figure>
          <span aria-hidden="true" className="fusion-plus">+</span>
          <figure><div className="fusion-swatch"><CanvasDetail region="reference" /></div><figcaption>融合参考图</figcaption></figure>
        </div>
        <figure className="fusion-result">
          <a href="/workbench/mouse-fusion-portrait.png" target="_blank" rel="noreferrer" aria-label="查看鼠标溶图结果原图（新窗口）">
            <Image unoptimized src="/workbench/mouse-fusion-portrait.webp" width={768} height={1376} alt="鼠标俯视图，深灰色镂空外壳围住中央滚轮，两侧透出橙色灯光" />
          </a>
          <figcaption>溶图结果</figcaption>
        </figure>
      </div>
      <figure className="fusion-machine">
        <a href={capture} target="_blank" rel="noreferrer" aria-label="查看画布实机原图（新窗口）">
          <Image unoptimized src={capture} width={captureWidth} height={captureHeight} alt="灵感harness 画布实机截图，两张输入图分别连到两个溶图节点，右侧展示横向与纵向两种鼠标方案。" />
        </a>
        <figcaption><div><strong>画布实机</strong><p>主体保留度 61% · 参考图融合度 100%</p></div><a href={capture} target="_blank" rel="noreferrer">放大原图 ↗</a></figcaption>
      </figure>
    </div>
  </section>;
}
