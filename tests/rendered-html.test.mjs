import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const html = await readFile(new URL("../dist/client/index.html", import.meta.url), "utf8");
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}

async function readRoute(route) {
  return readFile(new URL(`../dist/client/features/${route}/index.html`, import.meta.url), "utf8");
}

async function readTopLevelRoute(route) {
  return readFile(new URL(`../dist/client/${route}/index.html`, import.meta.url), "utf8");
}

function assertNoReleaseLinks(html) {
  assert.doesNotMatch(html, /github(?:usercontent|assets)?\.(?:com|io|dev)|git\.io\b|jiuqu1122-ops/i);
  assert.doesNotMatch(html, /版本记录|版本变更|桌面版更新|查看更新说明|version-link|release-note|10\.0\.11 更新/);
}

test("renders the finished Inspiration Drawer landing page", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assertNoReleaseLinks(html);
  assert.match(html, /<html[^>]+lang="zh-CN"/i);
  assert.match(html, /<title>灵感harness（灵感抽屉）｜设计师的一站式harness<\/title>/);
  assert.match(html, /<h1[^>]*>设计师的<span>一站式harness<\/span><\/h1>/);
  assert.match(html, /<img[^>]+src="\/workbench\/desktop-chat\.png"/);
  for (const text of ["项目对话", "无限画布", "素材抽屉", "产品主体图", "融合参考图", "溶图结果", "画布实机"]) {
    assert.ok(html.includes(text), text);
  }
  assert.match(html, /href="#canvas-fusion"/);
  assert.match(html, /id="canvas-fusion"/);
  assert.match(html, /<img[^>]+src="\/workbench\/canvas-fusion\.png"/);
  assert.doesNotMatch(html, /本地插件|把调研做成提案|随身音箱提案\.pptx|#presentation/);
  for (const route of ["/#workspace", "/features/materials/", "/features/notes/", "/features/pin/", "/space/"]) {
    assert.ok(html.includes('href="' + route + '"'), route);
  }
  assert.match(html, /Windows 版/);
  assert.match(html, /macOS Preview/);
  assert.match(html, /Android 版/);
  assert.match(html, /联系我们/);
  assert.match(html, /微信联系/);
  assert.match(html, /contact-wechat-qr\.png/);
  assert.match(html, /id="tutorial"/);
  assert.match(html, /<source src="https:\/\/inspirationdrawer-1475663212\.cos\.ap-singapore\.myqcloud\.com\/website\/demos\/[a-f0-9]{16}\/inspiration-harness-demo\.mp4" type="video\/mp4"/);
  assert.doesNotMatch(html, /(?:src|href)="\/inspiration-drawer-tutorial\.mp4"/);
  assert.match(html, /产品演示 · 01:10/);
  assert.match(html, /poster="\/workbench\/harness-demo-poster\.webp"/);
  const nginx = await readFile(new URL("../nginx.conf", import.meta.url), "utf8");
  const source = html.match(/<source src="([^"]+)" type="video\/mp4"/)?.[1];
  assert.ok(source);
  assert.ok(nginx.includes(`return 302 ${source};`));
  assert.match(html, /inspirationdrawer-1475663212\.cos\.ap-singapore\.myqcloud\.com\/downloads\/windows\/Inspiration-Harness-x64-setup\.exe/);
  assert.match(html, /inspirationdrawer-1475663212\.cos\.ap-singapore\.myqcloud\.com\/downloads\/macos\/preview\/Inspiration-Drawer-macOS-Preview\.zip/);
  assert.match(html, /href="https:\/\/api\.unmind\.art\/v1\/mobile\/apk"/);
  assert.doesNotMatch(html, /暂未上线/);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape|react-loading-skeleton/);
});

test("renders the product feature pages", async () => {
  const [materials, notes, pin] = await Promise.all([
    readRoute("materials"),
    readRoute("notes"),
    readRoute("pin"),
  ]);

  assert.match(materials, /把散落的素材/);
  assert.match(materials, /随身音箱/);
  assert.match(notes, /下一版要看的细节/);
  assert.match(notes, /从对话安排/);
  assert.match(pin, /重要参考/);
  assert.match(pin, /置顶参考/);

  for (const html of [materials, notes, pin]) {
    assertNoReleaseLinks(html);
    assert.match(html, /inspirationdrawer-1475663212\.cos\.ap-singapore\.myqcloud\.com\/downloads\/windows\/Inspiration-Harness-x64-setup\.exe/);
    assert.match(html, /href="\/#download"/);
    assert.match(html, /downloads\/macos\/preview\/Inspiration-Drawer-macOS-Preview\.zip/);
  }
});

test("renders inspiration space and the web admin console", async () => {
  const [space, admin] = await Promise.all([
    readTopLevelRoute("space"),
    readTopLevelRoute("admin"),
  ]);

  assertNoReleaseLinks(space);
  assertNoReleaseLinks(admin);
  assert.match(space, /灵感空间/);
  assert.match(space, /节点预设、工作流、创作提示词/);
  assert.match(space, /提示词分享/);
  assert.match(space, /上传前自动压缩/);
  assert.match(admin, /管理员后台/);
  assert.match(admin, /管理员密钥/);
});

test("renders the remote recharge shell with route-scoped frame policy", async () => {
  const [recharge, nginx] = await Promise.all([
    readTopLevelRoute("recharge"),
    readFile(new URL("../nginx.conf", import.meta.url), "utf8"),
  ]);

  assertNoReleaseLinks(recharge);
  assert.match(recharge, /积分充值/);
  assert.match(recharge, /安全充值会话/);
  assert.match(nginx, /location \/recharge\//);
  assert.match(nginx, /frame-ancestors tauri:\/\/localhost http:\/\/tauri\.localhost https:\/\/tauri\.localhost/);
  assert.doesNotMatch(nginx.match(/location \/recharge\/[\s\S]*?\n    }/)?.[0] ?? "", /X-Frame-Options/);
});
