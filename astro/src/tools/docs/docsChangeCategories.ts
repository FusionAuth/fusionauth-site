// descriptions show in a tooltip on each filter chip
export const docsChangeCategories = [
  { id: 'new',         label: 'New',         color: '#16a34a', description: 'A page or section about something the docs didn\'t cover before.' },
  { id: 'improved',    label: 'Improved',    color: '#2563eb', description: 'New examples, steps, diagrams, or fields on an existing page.' },
  { id: 'corrected',   label: 'Corrected',   color: '#d97706', description: 'The docs were wrong in a way that could change what you build.' },
  { id: 'reorganized', label: 'Reorganized', color: '#7c3aed', description: 'Pages moved, split, merged, renamed, or removed.' },
  { id: 'tools',       label: 'Tools',       color: '#71717a', description: 'A new or changed tool on the docs site, such as the JWT decoder or llms.txt.' },
] as const;

export type DocsChangeCategory = typeof docsChangeCategories[number]['id'];

export const docsChangeCategoryIds = docsChangeCategories.map(c => c.id) as [DocsChangeCategory, ...DocsChangeCategory[]];
