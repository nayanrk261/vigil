import IllustrationFrame from '../components/illustrations/IllustrationFrame.jsx';
import { useState } from 'react';
import HeroIllustration from '../components/illustrations/HeroIllustration.jsx';
import { AddServiceIllustration, AlertFlowIllustration, AlertsIllustration, ArchitectureIllustration, ChecksIllustration, IncidentsIllustration, MonitorIllustration, PulseIllustration, TeamsIllustration } from '../components/illustrations/ProductIllustrations.jsx';
import { Bell, Cable, Callout, CheckBadge, IsoBox, IsoConveyor, IsoPipe, IsoPlatform } from '../components/illustrations/primitives.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import useDocumentTitle from '../hooks/useDocumentTitle.js';

function ToolkitScene() {
  return <div className="landing-gradient-panel"><IllustrationFrame label="Isometric toolkit primitives including boxes, platform, conveyor, pipes, bell, check badge, cable and callout."><IsoPlatform/><IsoConveyor x={-120} y={10}/><IsoBox x={45} y={-20} z={26} state="accent"/><IsoBox x={130} y={5} z={20} width={62} depth={54} height={52} state="bad"/><IsoPipe d="M120 180 C220 110 330 130 410 190"/><Cable d="M320 250 C400 225 455 210 500 170"/><Bell x={505} y={155}/><CheckBadge x={418} y={230}/><Callout x={105} y={100} toX={210} toY={170} label="Primitives"/></IllustrationFrame></div>;
}

export default function IllustrationGallery() {
  useDocumentTitle('Illustration gallery');
  const [bounds, setBounds] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [forceReduced, setForceReduced] = useState(false);
  const [scrub, setScrub] = useState(0);
  const [scrubbing, setScrubbing] = useState(false);
  const controls={playing,forceReducedMotion:forceReduced,scrubPercent:scrubbing?scrub:null};
  const scenes=[['Monitor',MonitorIllustration],['Incidents',IncidentsIllustration],['Alerts',AlertsIllustration],['Teams',TeamsIllustration],['Add service',AddServiceIllustration],['Checks',ChecksIllustration],['Alert flow',AlertFlowIllustration],['Architecture',ArchitectureIllustration],['CTA pulse',PulseIllustration]];
  return <main data-bounds={bounds} className="min-h-screen bg-background px-4 py-10 text-text sm:px-6"><div className="mx-auto max-w-[1200px]"><div className="flex flex-wrap items-center gap-3"><h1 className="mr-auto text-3xl font-medium">Illustration gallery</h1><ThemeToggle/><label><input type="checkbox" checked={bounds} onChange={e=>setBounds(e.target.checked)}/> Show bounds</label><button className="landing-secondary-button" type="button" onClick={()=>{setScrubbing(false);setPlaying((value)=>!value)}}>{playing&&!scrubbing?'Pause':'Play'}</button><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={forceReduced} onChange={(event)=>setForceReduced(event.target.checked)}/>Force reduced motion</label></div><label className="mt-8 block text-sm text-muted">Timeline: {scrub}%<input className="mt-2 w-full" type="range" min="0" max="100" value={scrub} onChange={(event)=>{setScrub(Number(event.target.value));setScrubbing(true)}}/></label><div className="mt-10 grid gap-16"><section><h2 className="landing-section-title mb-6">Hero story</h2><HeroIllustration {...controls} onPlayingChange={setPlaying} showControls={false}/></section>{scenes.map(([name,Component])=><section key={name}><h2 className="mb-6 text-2xl font-semibold">{name}</h2><Component {...controls}/></section>)}<section><h2 className="landing-section-title mb-6">Primitive toolkit</h2><ToolkitScene/></section></div></div></main>;
}
