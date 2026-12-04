import { useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import { sanitizeHttpUrl } from '../utils/format';

interface ProductImageProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  aspectClassName?: string;
  iconSize?: number;
}

export function ProductImage({
  src,
  alt,
  className = '',
  aspectClassName = '',
  iconSize = 28,
}: ProductImageProps) {
  const [hasError, setHasError] = useState(false);
  const safeSrc = sanitizeHttpUrl(src);

  if (!safeSrc || hasError) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#FBF4EC] to-[#F3E5D8] text-[#9E8B8E] select-none ${aspectClassName} ${className}`}
        aria-label={alt}
      >
        <ShoppingBag size={iconSize} strokeWidth={1.6} className="text-[#C7B3B6]" />
        <span className="mt-1.5 text-[11px] font-medium text-[#A99699]">상품 이미지</span>
      </div>
    );
  }

  return (
    <img
      src={safeSrc}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setHasError(true)}
      className={`object-cover ${aspectClassName} ${className}`}
    />
  );
}
