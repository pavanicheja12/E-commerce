import { useState } from 'react';
import { Package } from 'lucide-react';

interface ProductThumbProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
}

export function ProductThumb({ src, alt, className = 'w-12 h-12' }: ProductThumbProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${className} rounded-lg border border-slate-200 bg-slate-100 flex items-center justify-center text-slate-400 shrink-0`}
        aria-label={alt}
      >
        <Package className="w-4 h-4" />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${className} rounded-lg border border-slate-200 object-cover bg-slate-100 shrink-0`}
    />
  );
}
