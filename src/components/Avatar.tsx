import { useState } from 'react';
import { User } from 'lucide-react';
import { sanitizeHttpUrl } from '../utils/format';

interface AvatarProps {
  src: string | null | undefined;
  name?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  ring?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-xs',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-16 h-16 text-lg',
  xl: 'w-20 h-20 text-xl',
};

export function Avatar({
  src,
  name,
  size = 'sm',
  ring = false,
  className = '',
}: AvatarProps) {
  const [errored, setErrored] = useState(false);
  const safeSrc = sanitizeHttpUrl(src);
  const initial = name?.trim()?.charAt(0)?.toUpperCase() || '';

  return (
    <div
      className={`relative shrink-0 rounded-full overflow-hidden flex items-center justify-center bg-[#F6EFE7] text-[#7D6C70] font-semibold ${
        SIZE_CLASSES[size]
      } ${ring ? 'ring-2 ring-[#D65D86] ring-offset-2 ring-offset-[#FFFFFF]' : 'border border-[#EFE6DC]'} ${className}`}
    >
      {safeSrc && !errored ? (
        <img
          src={safeSrc}
          alt={name || '프로필 이미지'}
          referrerPolicy="no-referrer"
          onError={() => setErrored(true)}
          className="w-full h-full object-cover"
        />
      ) : initial ? (
        <span>{initial}</span>
      ) : (
        <User size={size === 'lg' || size === 'xl' ? 24 : 16} strokeWidth={1.8} />
      )}
    </div>
  );
}
