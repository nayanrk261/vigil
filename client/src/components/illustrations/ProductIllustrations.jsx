import useScenePlayback from './useScenePlayback.js';
import { Bell, Cable, CheckBadge, IsoBox, IsoPipe, IsoPlatform, IsoScene } from './primitives.jsx';
import './illustrations.css';

function Scene({ label, children, playing = true, forceReducedMotion = false, scrubPercent = null, duration = 8, className = '' }) {
  const { ref, sceneProps } = useScenePlayback({ playing, forceReducedMotion, scrubPercent, duration });
  return <div ref={ref} {...sceneProps} className={`iso-scene-root product-scene ${className}`}><IsoScene label={label}>{children}</IsoScene></div>;
}

export function MonitorIllustration(props) {
  return <Scene {...props} label="A scheduler sends checks to three services and receives response times."><IsoPlatform x={-160} y={-85} width={340} depth={200}/>{[-115,0,115].map((x,index)=><IsoBox key={x} x={x} y={-20} z={15} width={70} depth={55} height={55+index*5} state="ok" label={['API','WEB','PAY'][index]}/>)}<IsoPipe d="M90 260 C180 160 300 150 450 225" className="scene-animated product-flow"/><g className="scene-animated response-bars">{[0,1,2].map((index)=><g key={index} transform={`translate(${365+index*46} ${285-index*18})`}><rect width="28" height={46+index*18} rx="4"/><text x="14" y={62+index*18} textAnchor="middle">{[118,164,213][index]} ms</text></g>)}</g><text className="scene-label" x="84" y="285">Scheduler tick</text></Scene>;
}

export function IncidentsIllustration(props) {
  const states = [['Open',100,'bad'],['Acknowledged',230,'warn'],['Monitoring',390,'accent'],['Resolved',540,'ok']];
  return <Scene {...props} duration={10} label="An incident ticket moves through open, acknowledged, monitoring and resolved, then can reopen."><path className="iso-cable" d="M90 245 H550"/><path className="scene-animated incident-return" d="M540 190 C430 80 195 80 100 190"/><g>{states.map(([label,x,state])=><g key={label} transform={`translate(${x} 245)`}><circle r="18" className={`state-node state-${state}`}/><text className="scene-label" x="0" y="42" textAnchor="middle">{label}</text></g>)}</g><g className="scene-animated incident-ticket"><rect x="70" y="205" width="62" height="28" rx="6"/><text x="101" y="223" textAnchor="middle">Incident</text></g><text className="scene-label" x="320" y="115" textAnchor="middle">Reopen returns to Open</text></Scene>;
}

export function AlertsIllustration(props) {
  return <Scene {...props} label="An alert rule sends a webhook. The first 503 response is retried and the second attempt is delivered."><IsoBox x={-120} y={-20} z={20} state="accent" label="RULE"/><Cable d="M225 220 C290 170 350 175 415 215" className="scene-animated alert-attempt"/><Bell x={462} y={205}/><g className="scene-animated alert-failed"><rect x="350" y="275" width="112" height="34" rx="6"/><text x="406" y="297" textAnchor="middle">Attempt 1 · 503</text></g><g className="scene-animated alert-sent"><rect x="350" y="275" width="134" height="34" rx="6"/><text x="417" y="297" textAnchor="middle">Attempt 2 · delivered</text></g></Scene>;
}

export function TeamsIllustration(props) {
  return <Scene {...props} label="Admin, lead and developer roles share a project with different permissions."><IsoPlatform x={-145} y={-75} width={340} depth={200}/>{[['Admin',-110,'accent'],['Lead',5,'warn'],['Developer',120,'ok']].map(([label,x,state])=><g key={label}><IsoBox x={x} y={-5} z={15} width={68} depth={54} height={58} state={state} label={label.slice(0,3).toUpperCase()}/><text className="scene-label" x={projectX(x)} y="330" textAnchor="middle">{label}</text></g>)}</Scene>;
}

function projectX(x) { return 320 + (x - 0) - (-5); }

export function AddServiceIllustration(props) {
  return <Scene {...props} label="A new service is placed onto a monitored project."><IsoPlatform/><g className="scene-animated add-service-block"><IsoBox x={-35} y={-10} z={18} state="accent" label="API"/></g><CheckBadge x={445} y={215} className="scene-animated add-service-check"/></Scene>;
}

export function ChecksIllustration(props) {
  return <Scene {...props} label="The scheduler sends a check to a checker and records its result."><IsoBox x={-150} y={0} z={10} state="accent" label="SCH"/><IsoBox x={15} y={0} z={10} state="ok" label="CHK"/><IsoBox x={160} y={0} z={10} state="neutral" label="DB"/><Cable d="M195 220 C270 170 325 175 380 215" className="scene-animated product-flow"/><Cable d="M360 250 C430 290 485 282 535 240" className="scene-animated product-flow delay-flow"/></Scene>;
}

export function AlertFlowIllustration(props) {
  return <Scene {...props} label="An incident event flows to an alert rule and then to a webhook endpoint."><IsoBox x={-140} y={0} z={12} state="bad" label="INC"/><IsoBox x={20} y={0} z={12} state="accent" label="RULE"/><Cable d="M190 230 C270 170 340 180 402 225" className="scene-animated product-flow"/><Bell x={510} y={210}/></Scene>;
}

export function ArchitectureIllustration(props) {
  const nodes = [['Scheduler',115,145],['Checker',275,145],['Incident engine',435,145],['Notifier',535,265],['MongoDB',275,330]];
  return <Scene {...props} duration={9} label="Data flows from the scheduler through the checker and incident engine to the notifier, with MongoDB beneath."><path className="architecture-line" d="M145 145 H245 M305 145 H405 M455 165 C500 185 525 210 535 235 M275 175 V300 M435 175 C410 260 350 300 305 320"/><path className="scene-animated architecture-flow" d="M115 145 H435 C500 145 535 205 535 265 C535 330 350 330 275 330"/>{nodes.map(([label,x,y],index)=><g key={label} transform={`translate(${x} ${y})`}><rect x="-55" y="-22" width="110" height="44" rx="7" className={index===4?'architecture-db':'architecture-node'}/><text textAnchor="middle" y="4">{label}</text></g>)}</Scene>;
}

export function PulseIllustration(props) {
  return <Scene {...props} duration={4} className="pulse-scene" label="A monitoring pulse travels toward a healthy service."><path className="iso-pipe scene-animated product-flow" d="M80 240 H520"/><circle className="scene-animated cta-pulse" cx="80" cy="240" r="8"/><CheckBadge x={540} y={240}/></Scene>;
}
