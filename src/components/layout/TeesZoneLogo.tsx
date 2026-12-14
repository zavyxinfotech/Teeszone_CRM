import { useState } from 'react';
import { cn } from '@/lib/utils';

interface TeesZoneLogoProps {
  className?: string;
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export function TeesZoneLogo({
  className,
  compact = false,
  size = 'md',
}: TeesZoneLogoProps) {
  const [imgError, setImgError] = useState(false);

  const heightClass =
    size === 'lg' ? 'h-12' : size === 'sm' ? 'h-7' : compact ? 'h-8' : 'h-9';

  return (
    <div className={cn('flex items-center gap-2.5 select-none', className)}>
      {!imgError ? (
        <img
          src="/assets/teeszone-logo.png"
          alt="TeesZone Clothing Private Limited"
          onError={() => setImgError(true)}
          className={cn(heightClass, 'w-auto max-w-[180px] object-contain shrink-0')}
        />
      ) : (
        <div
          className={cn(
            heightClass,
            'px-2.5 rounded border border-dashed border-primary/40 bg-accent/60 flex items-center justify-center text-[11px] font-medium text-primary shrink-0'
          )}
          title="Place official logo at public/assets/teeszone-logo.png"
        >
          teeszone-logo.png
        </div>
      )}
    </div>
  );
}
