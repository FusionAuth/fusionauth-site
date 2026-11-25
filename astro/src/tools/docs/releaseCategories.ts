export const releaseCategories = [
  { id: 'theme-update',        label: 'Theme Update',        color: 'var(--color-warning)' },
  { id: 'new-feature',         label: 'New Feature',         color: 'var(--color-success)' },
  { id: 'enhancement',         label: 'Enhancement',         color: 'var(--color-success)' },
  { id: 'known-issue',         label: 'Known Issue',         color: 'var(--color-warning)' },
  { id: 'deprecated',          label: 'Deprecated',          color: 'var(--color-warning)' },
  { id: 'fix',                 label: 'Fix',                 color: 'var(--color-success)' },
  { id: 'security',            label: 'Security',            color: 'var(--color-security)' },
  { id: 'internal',            label: 'Internal',            color: 'var(--color-neutral)' },
  { id: 'sdk',                 label: 'SDK',                 color: 'var(--color-neutral)' },
  { id: 'database-migration',  label: 'DB Migration',  color: 'var(--color-warning)' },
];

// colors are role tokens from style.css; New feature, Enhancement, and Fix share success, and the warning group shares one amber
// `impact` prop on <Item>; icon names match the Aside caution and danger types
export const releaseImpacts = [
  {
    id: 'caution',
    label: 'Requires review',
    chipLabel: 'Requires Review',
    description: 'This change may affect a small number of installations. Test before you update.',
    color: 'var(--color-danger)',
    icon: 'caution',
  },
  {
    id: 'breaking',
    label: 'Breaking change',
    chipLabel: 'Breaking Change',
    description: 'This change requires action in some installations. Read the note before you update.',
    color: 'var(--color-breaking)',
    icon: 'danger',
  },
];

// filter chips only, match items by `impact` instead of category
export const impactFilters = releaseImpacts.map(i => ({ id: `impact-${i.id}`, label: i.chipLabel, color: i.color }));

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

// filter chips are grouped by what the reader is deciding; ids match releaseCategories and impactFilters
export const filterGroups = [
  { label: "What's new", ids: ['security', 'new-feature', 'enhancement', 'fix'] },
  { label: 'Before you update', ids: ['impact-breaking', 'impact-caution', 'database-migration', 'deprecated', 'known-issue', 'theme-update'] },
  { label: 'Other', ids: ['sdk', 'internal'] },
];
