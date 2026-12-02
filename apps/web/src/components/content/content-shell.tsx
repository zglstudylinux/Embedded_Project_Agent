import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { ArrowRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';

interface ContentShellProps {
  eyebrow: string;
  title: string;
  description: string;
  icon: LucideIcon;
  ctaLabel?: string;
  ctaHref?: string;
  children?: React.ReactNode;
}

/** 内容模块页面的统一骨架（M1 接入真实数据后逐步替换内部内容） */
export function ContentShell({
  eyebrow,
  title,
  description,
  icon: Icon,
  ctaLabel,
  ctaHref,
  children,
}: ContentShellProps) {
  return (
    <div className="relative">
      <div className="pointer-events-none absolute inset-0 grid-bg opacity-[0.15]" />
      <div className="pointer-events-none absolute -right-32 top-0 size-[420px] rounded-full bg-primary/5 blur-[120px]" />

      <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <Badge variant="outline" className="mb-4 gap-1.5">
          <Icon className="size-3.5 text-primary" />
          {eyebrow}
        </Badge>
        <h1 className="max-w-2xl text-balance text-3xl font-bold tracking-tight sm:text-4xl">
          {title}
        </h1>
        <p className="mt-3 max-w-2xl text-pretty text-muted-foreground">{description}</p>

        {ctaLabel && ctaHref && (
          <Link
            href={ctaHref}
            className="mt-6 inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
          >
            {ctaLabel}
            <ArrowRight className="size-4" />
          </Link>
        )}

        {children}
      </div>
    </div>
  );
}

/** 内容未就绪时的占位提示 */
export function PlaceholderNote({
  title,
  detail,
}: {
  title: string;
  detail: string;
}) {
  return (
    <div className="mt-10 rounded-xl border border-dashed border-border bg-card/40 p-10 text-center">
      <p className="font-medium text-foreground/80">{title}</p>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
        {detail}
      </p>
    </div>
  );
}
