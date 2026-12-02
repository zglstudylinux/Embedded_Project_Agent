import type { Metadata, Viewport } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import { ThemeProvider } from '@/components/theme-provider';
import { SiteHeader } from '@/components/layout/site-header';
import { SiteFooter } from '@/components/layout/site-footer';
import { AuthProvider } from '@/lib/auth-context';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://127.0.0.1:3000'),
  title: {
    default: '嵌入式开发者平台 — 学习路线 · 项目 · 八股文 · Agent',
    template: '%s | 嵌入式开发者平台',
  },
  description:
    '面向嵌入式开发者的学习与项目平台：系统化学习路线、实战项目、八股文、企业面试题，以及熟悉自家开发板硬件的 AI Agent。',
  keywords: [
    '嵌入式',
    'ESP32',
    '学习路线',
    '嵌入式八股文',
    '嵌入式面试题',
    '嵌入式项目',
    '嵌入式 Agent',
  ],
  openGraph: {
    type: 'website',
    locale: 'zh_CN',
    title: '嵌入式开发者平台',
    description:
      '系统化学习路线、实战项目、八股文、企业面试题，以及熟悉自家开发板硬件的 AI Agent。',
    siteName: '嵌入式开发者平台',
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: dark)', color: 'hsl(220 24% 7%)' },
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <body className={`${inter.variable} ${jetbrainsMono.variable} antialiased`}>
        <ThemeProvider>
          <AuthProvider initialUser={null}>
            <div className="flex min-h-dvh flex-col">
              <SiteHeader />
              <main className="flex-1">{children}</main>
              <SiteFooter />
            </div>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
