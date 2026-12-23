import { useId } from 'react';

const dotColors = {
  ok: 'var(--success)',
  bad: 'var(--danger)',
  idle: 'var(--muted)',
};

export default function Logo({ size = 32, wordmarkSize = 21, showWordmark = true, status = 'idle', className = '' }) {
  const gradientId = `vigil-gradient-${useId().replaceAll(':', '')}`;
  const width = Math.round(size * (284 / 218));
  return <span className={`inline-flex items-center gap-2.5 text-text ${className}`} aria-label="Vigil">
    <svg width={width} height={size} viewBox="472 328 284 218" role="img" aria-hidden="true" className="shrink-0 overflow-visible">
      <defs><linearGradient id={gradientId} gradientUnits="userSpaceOnUse" x1="500" y1="336" x2="610" y2="535"><stop offset="0" stopColor="#8A68FD"/><stop offset="0.45" stopColor="#7A58F2"/><stop offset="1" stopColor="#3E2D8E"/></linearGradient></defs>
      <path d="M477 336H541Q563 336 574 356L652 492L598 541Z" fill={`url(#${gradientId})`}/>
      <path d="M674 404H739L669 531Q664 541 650 541H610Q596 541 592 536L650 424Q658 404 674 404Z" fill="#906BFC"/>
      <circle cx="727.2" cy="358.2" r="25" fill={dotColors[status] || dotColors.idle} className="transition-colors"/>
    </svg>
    {showWordmark && <span className="logo-wordmark font-semibold tracking-[-0.02em] text-current" style={{ fontSize: wordmarkSize }}>Vigil</span>}
  </span>;
}
