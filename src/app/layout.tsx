import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Browser Automation",
  description: "Browser automation workspace",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning data-scroll-behavior="smooth">
      <head><script dangerouslySetInnerHTML={{ __html: `try{document.documentElement.dataset.theme=localStorage.getItem("browser-automation-theme")==="dark"?"dark":"light"}catch{document.documentElement.dataset.theme="light"}` }} /></head>
      <body>{children}</body>
    </html>
  );
}
