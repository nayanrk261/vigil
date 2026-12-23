import { points, projectIso } from './projection.js';

const stateClass = (state) => `iso-state-${state || 'neutral'}`;

export function IsoBox({ x, y, z = 0, width = 80, depth = 64, height = 64, state, label, className = '' }) {
  const bottom = [projectIso(x,y,z),projectIso(x+width,y,z),projectIso(x+width,y+depth,z),projectIso(x,y+depth,z)];
  const top = [projectIso(x,y,z+height),projectIso(x+width,y,z+height),projectIso(x+width,y+depth,z+height),projectIso(x,y+depth,z+height)];
  const rightCenter = {
    x: (top[1].x + top[2].x + bottom[2].x + bottom[1].x) / 4,
    y: (top[1].y + top[2].y + bottom[2].y + bottom[1].y) / 4,
  };
  return <g className={`iso-box ${stateClass(state)} ${className}`}>
    <polygon className="iso-face iso-face-left" points={points(top[3],top[2],bottom[2],bottom[3])}/>
    <polygon className="iso-face iso-face-right" points={points(top[1],top[2],bottom[2],bottom[1])}/>
    <polygon className="iso-face iso-face-top" points={points(...top)}/>
    {label && <g className="iso-machine-details">
      <line className="iso-machine-vent" x1={rightCenter.x - 18} y1={rightCenter.y - 9} x2={rightCenter.x + 3} y2={rightCenter.y + 1}/>
      <line className="iso-machine-vent" x1={rightCenter.x - 18} y1={rightCenter.y - 3} x2={rightCenter.x + 3} y2={rightCenter.y + 7}/>
      <rect className="iso-machine-plate" x={rightCenter.x - 18} y={rightCenter.y + 12} width="35" height="15" rx="3"/>
      <text className="iso-machine-label" x={rightCenter.x - 0.5} y={rightCenter.y + 23} textAnchor="middle">{label}</text>
      <circle className="iso-machine-light" cx={top[1].x - 10} cy={top[1].y + 9} r="4"/>
    </g>}
  </g>;
}

export function IsoPlatform({ x = -170, y = -90, z = 0, width = 340, depth = 200, className = '' }) {
  return <IsoBox x={x} y={y} z={z} width={width} depth={depth} height={14} className={`iso-platform ${className}`}/>;
}

export function IsoConveyor({ x, y, z = 12, width = 180, depth = 52, className = '' }) {
  return <g className={`iso-conveyor ${className}`}><IsoBox x={x} y={y} z={z} width={width} depth={depth} height={12}/>{[0,1,2,3].map((index)=>{const a=projectIso(x+28+index*38,y,z+13);const b=projectIso(x+28+index*38,y+depth,z+13);return <line key={index} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="iso-detail"/>})}</g>;
}

export function IsoPipe({ d, className = '' }) {
  return <path d={d} className={`iso-pipe ${className}`} fill="none"/>;
}

export function Cable({ d, className = '' }) {
  return <path d={d} className={`iso-cable ${className}`} fill="none" markerEnd="url(#iso-arrow)"/>;
}

export function Bell({ x, y, className = '' }) {
  return <g className={className} transform={`translate(${x} ${y})`}><path className="iso-symbol" d="M-18 12h36l-5-7V-7c0-14-26-14-26 0V5z"/><path className="iso-symbol" d="M-5 16c2 7 8 7 10 0"/></g>;
}

export function CheckBadge({ x, y, className = '' }) {
  return <g className={className} transform={`translate(${x} ${y})`}><circle r="18" className="iso-badge"/><path d="m-8 0 6 6 11-13" className="iso-badge-mark"/></g>;
}

export function Callout({ x, y, toX, toY, label, align = 'start' }) {
  const endX = align === 'end' ? x - 8 : x + 8;
  return <g className="iso-callout"><path d={`M${toX} ${toY} L${x} ${y} L${endX} ${y}`} /><text x={align === 'end' ? x - 12 : x + 12} y={y + 4} textAnchor={align}>{label}</text></g>;
}

export function IsoScene({ label, children, decorative = false, className = '', viewBox = '0 0 640 480' }) {
  return <svg viewBox={viewBox} className={className} role={decorative ? undefined : 'img'} aria-label={decorative ? undefined : label} aria-hidden={decorative || undefined} preserveAspectRatio="xMidYMid meet"><defs><marker id="iso-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" className="iso-arrowhead"/></marker></defs>{children}</svg>;
}
