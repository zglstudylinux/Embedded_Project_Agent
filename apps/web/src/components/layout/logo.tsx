import Link from 'next/link';
import { cn } from '@/lib/utils';

/** 品牌 Logo：芯片轮廓 + 引脚，纯 SVG 无外部依赖 */
export function Logo({ className, size = 28 }: { className?: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={cn('shrink-0', className)}
      aria-hidden="true"
    >
      <rect x="7" y="7" width="18" height="18" rx="3" stroke="currentColor" strokeWidth="1.8" />
      <rect x="12" y="12" width="8" height="8" rx="1.5" fill="currentColor" opacity="0.85" />
      {[10, 14, 18, 22].map((y) => (
        <g key={`l-${y}`}>
          <path d={`M7 ${y}H3`} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <path d={`M29 ${y}H25`} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      ))}
      {[10, 14, 18, 22].map((x) => (
        <g key={`v-${x}`}>
          <path d={`M${x} 7V3`} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          <path d={`M${x} 29V25`} stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      ))}
    </svg>
  );
}

export function LogoLink({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn(
        'group flex items-center gap-2.5 font-semibold tracking-tight',
        className,
      )}
      aria-label="返回首页"
    >
      <span className="text-primary transition-transform duration-300 group-hover:rotate-6">
        <Logo />
      </span>
      <span className="flex flex-col leading-none">
        <span className="text-[15px] tracking-tight">嵌入式开发者平台</span>
        <span className="mt-1 font-mono text-[10px] uppercase tracking-[0.18em] text-muted-foreground">
          Embedded Platform
        </span>
      </span>
    </Link>
  );
}
