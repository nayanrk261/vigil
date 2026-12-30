import IllustrationFrame from './IllustrationFrame.jsx';
import { Pause, Play } from 'lucide-react';
import { useState } from 'react';
import useScenePlayback from './useScenePlayback.js';
import { Bell, Callout, CheckBadge, IsoBox, IsoPipe, IsoPlatform } from './primitives.jsx';
import './illustrations.css';

function IncidentChip({ className, label }) { return <g className={`hero-chip scene-animated ${className}`}><rect x="300" y="265" width="305" height="38" rx="10"/><circle className="chip-dot" cx="320" cy="284" r="5"/><text x="334" y="292">{label}</text></g>; }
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
    {showControls && <button type="button" onClick={togglePlayback} className="relative ml-auto mr-4 mt-4 flex h-10 w-10 items-center justify-center rounded-[10px] border border-border bg-surface/90 text-text shadow-sm backdrop-blur hover:bg-surface-2" aria-label={playing ? 'Pause reliability animation' : 'Play reliability animation'}>{playing ? <Pause size={17}/> : <Play size={17}/>}</button>}
    <IllustrationFrame label="Three monitored services receive checks. One fails, opens an incident and alerts the team, then recovers through acknowledged, monitoring and resolved states.">
      <IsoPlatform x={-150} y={-85} width={345} depth={170}/><IsoPipe d="M118 208 Q200 126 282 170" className="hero-check-pipe scene-animated"/><IsoPipe d="M555 140 Q590 160 640 120" className="hero-alert-pipe scene-animated"/>
      <IsoBox x={-125} y={-20} z={16} width={70} depth={56} height={56} state="ok" label="API"/><IsoBox x={-10} y={-40} z={16} width={70} depth={56} height={68} state="ok" label="WEB"/><IsoBox x={105} y={-60} z={16} width={70} depth={56} height={60} state="ok" label="PAY"/><IsoBox x={105} y={-60} z={16} width={70} depth={56} height={60} state="bad" label="PAY" className="hero-failure-layer scene-animated"/><IsoBox x={105} y={-60} z={16} width={70} depth={56} height={60} state="ok" label="PAY" className="hero-recovered-layer scene-animated"/>
      <g className="hero-bell-visible scene-animated"><Bell x={640} y={120} className="hero-bell-ring scene-animated"/></g><CheckBadge x={418} y={202} className="hero-check-badge scene-animated"/>
      <IncidentChip className="hero-incident-open" label="Incident open"/><IncidentChip className="hero-incident-ack" label="Acknowledged"/><IncidentChip className="hero-incident-monitoring" label="Monitoring"/><IncidentChip className="hero-incident-resolved" label="Resolved"/>
      <Callout x={130} y={-74} toX={215} toY={-24} label="Service"/><Callout x={75} y={270} toX={118} toY={208} label="Check"/><Callout x={580} y={-32} toX={545} toY={110.5} label="Incident" align="end"/><Callout x={680} y={28} toX={640} toY={108} label="Alert" align="end"/>
    </IllustrationFrame>
    {showActivity && <div className="live-activity-card" aria-live="off"><p className="text-[13px] font-medium text-text">Live activity</p><div className="relative mt-3 h-[72px]">{activityFrames.map(([className, rows])=><div key={className} className={`activity-phase ${className}`}>{rows.map(([subject, detail],index)=><div key={`${subject}-${detail}`} className="flex items-center gap-2 py-1 text-xs tabular-nums"><span className={`h-1.5 w-1.5 rounded-full ${index===1&&className!=='activity-healthy'?'bg-danger':'bg-success'}`}/><span className="font-medium text-text">{subject}</span><span className="truncate text-muted">· {detail}</span></div>)}</div>)}</div></div>}
  </div>;
}
