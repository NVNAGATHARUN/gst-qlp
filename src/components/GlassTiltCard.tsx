import React, { useRef } from 'react';

interface GlassTiltCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  maxTilt?: number;
  className?: string;
}

/**
 * Interactive 3D perspective tilt + soft cursor spotlight card.
 * GPU-accelerated via transform/CSS variables; automatically calm on touch devices.
 */
export default function GlassTiltCard({
  children,
  maxTilt = 6,
  className = '',
  style,
  ...rest
}: GlassTiltCardProps) {
  const ref = useRef<HTMLDivElement>(null);

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - y) * maxTilt * 2;
    const ry = (x - 0.5) * maxTilt * 2;
    ref.current.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
    ref.current.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
    ref.current.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateY(-3px)`;
  };

  const handleLeave = () => {
    if (!ref.current) return;
    ref.current.style.transform = '';
    ref.current.style.setProperty('--mx', '50%');
    ref.current.style.setProperty('--my', '0%');
  };

  return (
    <div
      ref={ref}
      onPointerMove={handleMove}
      onPointerLeave={handleLeave}
      className={`qi-tilt-card ${className}`}
      style={style}
      {...rest}
    >
      {children}
    </div>
  );
}
