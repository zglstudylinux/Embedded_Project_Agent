import Link from 'next/link';
import { Logo } from './logo';

const SITE_LINKS = [
  { label: '学习路线', href: '/roadmap' },
  { label: '实战项目', href: '/projects' },
  { label: '八股文', href: '/articles' },
  { label: '面试题', href: '/interview' },
  { label: 'Agent 平台', href: '/agent' },
];

const RESOURCE_LINKS = [
  { label: 'GitHub 仓库', href: 'https://github.com/zglstudylinux/Embedded_Project_Agent' },
  { label: '快速开始', href: '/docs/quickstart' },
  { label: '内容贡献', href: '/docs/contributing' },
];

export function SiteFooter() {
  const year = new Date().getFullYear();

  return (
    <footer className="border-t border-border/60 bg-card/30">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-[1.5fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-2.5 text-primary">
              <Logo size={26} />
              <span className="text-sm font-semibold text-foreground">嵌入式开发者平台</span>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">
              从学习路线到上手实战，从八股文到企业面试题，再到熟悉自家开发板硬件的 AI Agent
              —— 让嵌入式学习不再靠碎片拼凑。
            </p>
            <p className="mt-4 font-mono text-xs text-muted-foreground/70">
              ESP32 · T113 · RK · STM32
            </p>
          </div>

          <div>
            <h3 className="text-sm font-medium">平台</h3>
            <ul className="mt-4 space-y-2.5">
              {SITE_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-medium">资源</h3>
            <ul className="mt-4 space-y-2.5">
              {RESOURCE_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="text-sm text-muted-foreground transition-colors hover:text-foreground"
                    {...(link.href.startsWith('http')
                      ? { target: '_blank', rel: 'noreferrer noopener' }
                      : {})}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-border/60 pt-6 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>© {year} 嵌入式开发者平台. MIT License.</p>
          <p className="font-mono">
            <span className="text-muted-foreground/60">站点备案号：</span>
            <span className="text-muted-foreground/40">待补充</span>
          </p>
        </div>
      </div>
    </footer>
  );
}
