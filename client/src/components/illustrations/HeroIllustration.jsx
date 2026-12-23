import { Pause, Play } from 'lucide-react';
import { useState } from 'react';
import useScenePlayback from './useScenePlayback.js';
import { Bell, Callout, CheckBadge, IsoBox, IsoPipe, IsoPlatform, IsoScene } from './primitives.jsx';
import './illustrations.css';

function IncidentChip({ className, label }) { return <g className={`hero-chip scene-animated ${className}`}><rect x="344" y="300" width="176" height="38" rx="10"/><circle className="chip-dot" cx="364" cy="319" r="5"/><text x="378" y="323">{label}</text></g>; }
const activityFrames = [
  ['activity-healthy', [['api', 'check passed · 182 ms'], ['web app', 'check passed · 124 ms'], ['payments', 'check passed · 211 ms']]],
  ['activity-failure', [['api', 'check passed · 176 ms'], ['payments', 'check failed · timeout'], ['failure threshold', '2 of 2']]],
  ['activity-alert', [['payments', 'check failed · timeout'], ['incident opened', 'major'], ['webhook delivered', 'attempt 1']]],
  ['activity-resolved', [['payments', 'check passed · 146 ms'], ['incident resolved', 'recovery verified'], ['webhook delivered', 'attempt 1']]],
];

export default function HeroIllustration({ playing: controlledPlaying, onPlayingChange, forceReducedMotion = false, scrubPercent = null, showControls = true, plain = false, showActivity = true }) {
  const [localPlaying, setLocalPlaying] = useState(true);
  const playing = controlledPlaying ?? localPlaying;
  const { ref, sceneProps } = useScenePlayback({ playing, forceReducedMotion, scrubPercent, duration: 10 });
  function togglePlayback() { const next = !playing; if (controlledPlaying === undefined) setLocalPlaying(next); onPlayingChange?.(next); }
  return <div ref={ref} {...sceneProps} className={`iso-scene-root ${plain ? 'rounded-lg border border-border bg-surface' : 'landing-gradient-panel'}`}>
    {showControls && <button type="button" onClick={togglePlayback} className="absolute right-4 top-4 z-20 inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-border bg-surface/90 text-text shadow-sm backdrop-blur hover:bg-surface-2" aria-label={playing ? 'Pause reliability animation' : 'Play reliability animation'}>{playing ? <Pause size={17}/> : <Play size={17}/>}</button>}
    <IsoScene viewBox="20 -32 600 462" className="hero-scene-svg relative z-10" label="Three monitored services receive checks. One fails, opens an incident and alerts the team, then recovers through acknowledged, monitoring and resolved states.">
      <IsoPlatform x={-140} y={-70} width={300} depth={170}/><IsoPipe d="M118 208 C195 146 259 143 334 190" className="hero-check-pipe scene-animated"/><IsoPipe d="M405 205 C451 184 477 166 505 158" className="hero-alert-pipe scene-animated"/>
      <IsoBox x={-94} y={-26} z={16} width={70} depth={56} height={56} state="ok" label="API"/><IsoBox x={-1} y={-30} z={16} width={70} depth={56} height={68} state="ok" label="WEB"/><IsoBox x={92} y={-26} z={16} width={70} depth={56} height={60} state="ok" label="PAY"/><IsoBox x={92} y={-26} z={16} width={70} depth={56} height={60} state="bad" label="PAY" className="hero-failure-layer scene-animated"/><IsoBox x={92} y={-26} z={16} width={70} depth={56} height={60} state="ok" label="PAY" className="hero-recovered-layer scene-animated"/>
      <g className="hero-bell-visible scene-animated"><Bell x={516} y={158} className="hero-bell-ring scene-animated"/></g><CheckBadge x={418} y={202} className="hero-check-badge scene-animated"/>
      <IncidentChip className="hero-incident-open" label="Incident open"/><IncidentChip className="hero-incident-ack" label="Acknowledged"/><IncidentChip className="hero-incident-monitoring" label="Monitoring"/><IncidentChip className="hero-incident-resolved" label="Resolved"/>
      <Callout x={70} y={35} toX={205} toY={80} label="Service"/><Callout x={75} y={270} toX={235} toY={163} label="Check"/><Callout x={576} y={365} toX={520} toY={319} label="Incident" align="end"/><Callout x={582} y={86} toX={516} toY={136} label="Alert" align="end"/>
    </IsoScene>
    {showActivity && <div className="live-activity-card" aria-live="off"><p className="text-[13px] font-medium text-text">Live activity</p><div className="relative mt-3 h-[72px]">{activityFrames.map(([className, rows])=><div key={className} className={`activity-phase ${className}`}>{rows.map(([subject, detail],index)=><div key={`${subject}-${detail}`} className="flex items-center gap-2 py-1 text-xs tabular-nums"><span className={`h-1.5 w-1.5 rounded-full ${index===1&&className!=='activity-healthy'?'bg-danger':'bg-success'}`}/><span className="font-medium text-text">{subject}</span><span className="truncate text-muted">· {detail}</span></div>)}</div>)}</div></div>}
  </div>;
}
