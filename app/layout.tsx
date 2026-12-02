import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "灵感harness（灵感抽屉）｜设计师的一站式harness",
  description: "灵感harness 是设计师的一站式harness。用素材抽屉整理设计参考，在无限画布上比较方案，在项目对话中检索资料、制作可编辑的演示稿。",
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon.ico",
  },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
