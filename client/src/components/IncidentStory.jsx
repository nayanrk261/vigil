import useScenePlayback from './illustrations/useScenePlayback.js';

const stages = [
  ['Check failed', 'payments · timeout', 'bad'],
  ['Incident opened', 'major', 'accent'],
  ['Alert sent', 'webhook · attempt 1', 'accent'],
  ['Recovered', '146 ms', 'ok'],
];

export default function IncidentStory() {
  const { ref, sceneProps } = useScenePlayback({ duration: 12 });
  return <div ref={ref} {...sceneProps} className="auth-pipeline" role="img" aria-label="A failed check opens an incident, sends an alert, and then recovers.">
    <div className="auth-pipeline-line" aria-hidden="true"/>
    <span className="auth-pipeline-traveller" aria-hidden="true"/>
    <div className="auth-pipeline-nodes">
      {stages.map(([label, detail, tone], index) => <div key={label} className={`auth-pipeline-node auth-pipeline-${tone}`} style={{ '--pipeline-stage': index }}>
        <span className="auth-pipeline-dot" aria-hidden="true"/>
        <span className="auth-pipeline-label">{label}</span>
        <span className="auth-pipeline-detail">{detail}</span>
      </div>)}
    </div>
  </div>;
}
