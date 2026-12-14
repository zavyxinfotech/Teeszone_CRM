import { cn } from '@/lib/utils';

interface TeesZoneLogoProps {
  className?: string;
  compact?: boolean;
  variant?: 'horizontal' | 'stacked';
  size?: 'sm' | 'md' | 'lg';
}

export function TeesZoneLogo({
  className,
  compact = false,
  variant = 'horizontal',
  size = 'md',
}: TeesZoneLogoProps) {
  if (compact) {
    return (
      <div className={cn('flex items-center justify-center select-none', className)}>
        <img
          src="/assets/teeszone-icon.png"
          alt="TeesZone"
          className="h-8 w-8 object-contain shrink-0"
        />
      </div>
    );
  }

  if (variant === 'stacked') {
    const heightClass = size === 'lg' ? 'h-24' : size === 'sm' ? 'h-14' : 'h-20';
    return (
      <div className={cn('flex items-center justify-center select-none', className)}>
        <img
          src="/assets/teeszone-logo-stacked.png"
          alt="TeesZone — Elevate your Style with Custom Tees"
          className={cn(heightClass, 'w-auto object-contain shrink-0')}
        />
      </div>
    );
  }

  const heightClass = size === 'lg' ? 'h-10' : size === 'sm' ? 'h-7' : 'h-8';
  return (
    <div className={cn('flex items-center select-none', className)}>
      <img
        src="/assets/teeszone-logo-horizontal.png"
        alt="TeesZone — Elevate your Style with Custom Tees"
        className={cn(heightClass, 'w-auto max-w-[180px] object-contain shrink-0')}
      />
    </div>
  );
}
