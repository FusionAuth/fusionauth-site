// descriptions show in a tooltip on each filter chip
export const docsChangeCategories = [
  { id: 'new',         label: 'New',         color: '#16a34a', description: 'A page or section about something the docs didn\'t cover before.' },
  { id: 'improved',    label: 'Improved',    color: '#2563eb', description: 'New examples, steps, diagrams, or fields on an existing page.' },
  { id: 'corrected',   label: 'Corrected',   color: '#d97706', description: 'The docs were wrong in a way that could change what you build.' },
  { id: 'reorganized', label: 'Reorganized', color: '#7c3aed', description: 'Pages moved, split, merged, renamed, or removed.' },
  { id: 'tools',       label: 'Tools',       color: '#71717a', description: 'A new or changed tool on the docs site, such as the JWT decoder or search.' },
] as const;

// `impact: review` on an entry; same icon and color as the release notes caution impact
export const docsChangeImpact = {
  id: 'review',
  label: 'Check your integration',
  chipLabel: 'Check Your Integration',
  description: 'The docs described behavior that FusionAuth doesn\'t have. Compare the linked page with your code or configuration.',
  color: 'var(--color-caution)',
  icon: 'caution',
} as const;

// filter chip only, matches items by tag instead of category
export const docsChangeImpactFilter = { id: `impact-${docsChangeImpact.id}`, label: docsChangeImpact.chipLabel, color: docsChangeImpact.color, description: docsChangeImpact.description };

export type DocsChangeCategory = typeof docsChangeCategories[number]['id'];

export const docsChangeCategoryIds = docsChangeCategories.map(c => c.id) as [DocsChangeCategory, ...DocsChangeCategory[]];
