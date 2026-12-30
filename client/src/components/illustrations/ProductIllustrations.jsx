import IllustrationFrame from './IllustrationFrame.jsx';
import useScenePlayback from './useScenePlayback.js';
import { Bell, Cable, CheckBadge, IsoBox, IsoPipe, IsoPlatform } from './primitives.jsx';
import './illustrations.css';

function Scene({ label, children, playing = true, forceReducedMotion = false, scrubPercent = null, duration = 8, ratio = '16 / 10', className = '' }) {
  const { ref, sceneProps } = useScenePlayback({ playing, forceReducedMotion, scrubPercent, duration });
  return <div ref={ref} {...sceneProps} className={`iso-scene-root product-scene ${className}`}><IllustrationFrame ratio={ratio} label={label}>{children}</IllustrationFrame></div>;
}

export function MonitorIllustration(props) {
  return <Scene {...props} label="A scheduler sends checks to three services and receives response times."><IsoPlatform x={-160} y={-85} width={340} depth={200}/>{[-115,0,115].map((x,index)=><IsoBox key={x} x={x} y={-20} z={15} width={70} depth={55} height={55+index*5} state="ok" label={['API','WEB','PAY'][index]}/>)}<IsoPipe d="M90 260 C180 160 300 150 450 225" className="scene-animated product-flow"/><g className="scene-animated response-bars">{[0,1,2].map((index)=><g key={index} transform={`translate(${285+index*115} ${285-index*18})`}><rect width="28" height={46+index*18} rx="4"/><text x="14" y={80+index*18} textAnchor="middle">{[118,164,213][index]} ms</text></g>)}</g><text className="scene-label" x="84" y="300">Scheduler tick</text></Scene>;
}

export function IncidentsIllustration(props) {
  const states = [['Open',100,'bad'],['Acknowledged',230,'warn'],['Monitoring',390,'accent'],['Resolved',540,'ok']];
  return <Scene {...props} duration={10} label="An incident ticket moves through open, acknowledged, monitoring and resolved, then can reopen."><path className="iso-cable" d="M90 245 H550"/><path className="scene-animated incident-return" d="M540 190 C430 80 195 80 100 190"/><g>{states.map(([label,x,state],index)=><g key={label} transform={`translate(${x} 245)`}><circle r="18" className={`state-node state-${state}`}/><text className="scene-label" x="0" y={index%2?82:45} textAnchor="middle">{label}</text></g>)}</g><g className="scene-animated incident-ticket"><rect x="38" y="180" width="126" height="38" rx="6"/><text x="101" y="206" textAnchor="middle">Incident</text></g><text className="scene-label" x="320" y="85" textAnchor="middle">Reopen returns to Open</text></Scene>;
}

export function AlertsIllustration(props) {
  return <Scene {...props} label="An alert rule sends a webhook. The first 503 response is retried and the second attempt is delivered."><IsoBox x={-160} y={-20} z={20} state="accent" label="RULE"/><Cable d="M260 50 Q460 25 635 142" className="scene-animated alert-attempt"/><Bell x={650} y={158}/><g className="scene-animated alert-failed"><rect x="400" y="209" width="212" height="34" rx="6"/><text x="506" y="231" textAnchor="middle">Attempt 1 · 503</text></g><g className="scene-animated alert-sent"><rect x="374" y="209" width="264" height="34" rx="6"/><text x="506" y="231" textAnchor="middle">Attempt 2 · delivered</text></g></Scene>;
}

export function TeamsIllustration(props) {
  return <Scene {...props} label="Admin, lead and developer roles share a project with different permissions."><IsoPlatform x={-145} y={-75} width={340} depth={200}/>{[['Admin',-110,'accent'],['Lead',5,'warn'],['Developer',120,'ok']].map(([label,x,state])=><g key={label}><IsoBox x={x} y={-5} z={15} width={68} depth={54} height={58} state={state} label={label.slice(0,3).toUpperCase()}/><text className="scene-label" x={projectX(x)} y="309" textAnchor="middle">{label}</text></g>)}</Scene>;
}

function projectX(x) { return 320 + (x - 0) - (-5); }

export function AddServiceIllustration(props) {
  return <Scene {...props} ratio="4 / 3" label="A new service is placed onto a monitored project."><IsoPlatform/><g className="scene-animated add-service-block"><IsoBox x={-35} y={-10} z={18} state="accent" label="API"/></g><g className="scene-animated add-service-check"><circle className="created-pulse scene-animated" cx="435" cy="52" r="22"/><CheckBadge x={435} y={52}/><text x="466" y="60">Created</text></g></Scene>;
}

export function ChecksIllustration(props) {
  return <Scene {...props} ratio="4 / 3" label="The scheduler sends a check to a checker and records its result."><Cable d="M180 45 L325 120 L475 195" className="scene-animated product-flow"/>{[-165,0,165].map((x,i)=><IsoBox key={x} x={x} y={0} z={10} state={["accent","ok","neutral"][i]} label={["SCH","CHK","DB"][i]}/>)}</Scene>;
}

export function AlertFlowIllustration(props) {
  return <Scene {...props} ratio="4 / 3" label="An incident event flows to an alert rule and then to a webhook endpoint."><IsoBox x={-140} y={0} z={12} state="bad" label="INC"/><IsoBox x={20} y={0} z={12} state="accent" label="RULE"/><Cable d="M246 65 L276 80 M420 155 L495 200" className="scene-animated product-flow"/><Bell x={510} y={210}/></Scene>;
}

export function ArchitectureIllustration(props) {
  const nodes = ['Scheduler', 'Checker', 'Incident engine', 'Notifier'];
  return <Scene {...props} ratio="16 / 9" duration={9} label="Scheduler to Checker to Incident engine to Notifier, backed by MongoDB.">
    <IsoPlatform x={-185} y={-185} width={370} depth={370}/>
    <text x="320" y="238" textAnchor="middle">MongoDB</text>
    <path className="architecture-line" d="M20 70 H620"/>
    <path className="scene-animated architecture-flow" d="M20 70 H620"/>
    {nodes.map((name,i) => {
      const x = 20 + i * 200;
      const y = i % 2 ? -114 : -190;
      return <g key={name}>
        <IsoBox x={x/2-200} y={120-x/2} z={16} width={80} depth={80} height={72} state={['accent','ok','bad','warn'][i]}/>
        <path className="architecture-line" d={'M'+x+' 20 V'+(y+18)}/>
        <text x={x} y={y} textAnchor="middle">{name}</text>
      </g>;
    })}
  </Scene>;
}

export function PulseIllustration(props) {
  return <Scene {...props} ratio="4 / 1" duration={4} className="pulse-scene" label="A monitoring pulse travels toward a healthy service."><path className="iso-pipe scene-animated product-flow" d="M80 240 H520"/><circle className="scene-animated cta-pulse" cx="80" cy="240" r="8"/><CheckBadge x={540} y={240}/></Scene>;
}
