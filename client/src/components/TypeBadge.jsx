// One colour per kind of event, so cards can be told apart at a glance
const KINDS = { SOLO: ['Workshop', 'solo'], TEAM: ['Team event', 'team'], HACKATHON: ['Hackathon', 'hack'] };
export default function TypeBadge({ type }) { const [label, cls] = KINDS[type] || [type, 'solo']; return <span className={`badge kind ${cls}`}>{label}</span>; }
