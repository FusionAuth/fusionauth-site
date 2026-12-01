// descriptions show in a tooltip on each filter chip
export const releaseCategories = [
  { id: 'theme-update',        label: 'Theme Update',        color: '#e11d48', description: 'The default themes changed. Review your custom themes before you update.' },
  { id: 'new-feature',         label: 'New Feature',         color: '#16a34a', description: 'Something FusionAuth could not do before.' },
  { id: 'enhancement',         label: 'Enhancement',         color: '#2563eb', description: 'An improvement to an existing feature.' },
  { id: 'known-issue',         label: 'Known Issue',         color: '#bb4448', description: 'A known problem in this release.' },
  { id: 'deprecated',          label: 'Deprecated',          color: '#ffcc48', description: 'A feature that still works, but that a future release removes.' },
  { id: 'fix',                 label: 'Fix',                 color: '#d97706', description: 'A bug fix.' },
  { id: 'security',            label: 'Security',            color: '#566f98', description: 'A fixed vulnerability or a stronger protection.' },
  { id: 'internal',            label: 'Internal',            color: '#71717a', description: 'A change with no effect on how you use FusionAuth.' },
  { id: 'sdk',                 label: 'SDK',                 color: '#d98fd9', description: 'A change to a client library or SDK.' },
  { id: 'database-migration',  label: 'Database Migration',  color: '#aa1d48', description: 'The update changes the database schema.' },
];

// `impact` prop on <Item>; icon names match the Aside caution and danger types
export const releaseImpacts = [
  {
    id: 'caution',
    label: 'Requires review',
    chipLabel: 'Requires Review',
    description: 'This change may affect a small number of installations. Test before you update.',
    // token so each color mode passes 4.5:1; #ea580c was 3.6:1 on white
    color: 'var(--color-caution)',
    icon: 'caution',
  },
  {
    id: 'breaking',
    label: 'Breaking change',
    chipLabel: 'Breaking Change',
    description: 'This change requires action in some installations. Read the note before you update.',
    color: '#dc2626',
    icon: 'danger',
  },
];

// filter chips only, match items by `impact` instead of category
export const impactFilters = releaseImpacts.map(i => ({ id: `impact-${i.id}`, label: i.chipLabel, color: i.color, description: i.description }));

const impactHint = 'impact="breaking" or impact="caution"';

export function getReleaseCategory(id: string) {
  const cat = releaseCategories.find(c => c.id === id);
  if (!cat) {
    const hint = id === 'breaking-change' ? ` Use a regular category and add ${impactHint}.` : '';
    throw new Error(`Unknown release note category "${id}".${hint}`);
  }
  return cat;
}

export function getReleaseImpact(id: string) {
  const impact = releaseImpacts.find(i => i.id === id);
  if (!impact) {
    throw new Error(`Unknown release note impact "${id}". Use ${impactHint}.`);
  }
  return impact;
}

export function rejectBreakingFlag(props: Record<string, unknown>) {
  if ('breaking' in props) throw new Error(`The release note \`breaking\` flag was removed. Use ${impactHint} instead.`);
}
