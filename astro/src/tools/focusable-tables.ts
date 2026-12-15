// a table that scrolls sideways needs a tab stop so keyboard users can scroll it (WCAG 2.1.1); narrow tables get none
const SCROLLING_TABLES = 'table:not(.abt-table, .abt-grid-table)';

export function focusScrollingTables(root: ParentNode = document) {
  const update = (table: HTMLElement) => {
    const scrolls = table.scrollWidth > table.clientWidth + 1;
    if (scrolls && !table.hasAttribute('tabindex')) {
      table.tabIndex = 0;
      table.dataset.scrollFocus = '';
    } else if (!scrolls && 'scrollFocus' in table.dataset) {
      // only remove a tab stop this script added
      table.removeAttribute('tabindex');
      delete table.dataset.scrollFocus;
    }
  };
  const observer = new ResizeObserver(entries => entries.forEach(entry => update(entry.target as HTMLElement)));
  root.querySelectorAll<HTMLElement>(SCROLLING_TABLES).forEach(table => observer.observe(table));
}
