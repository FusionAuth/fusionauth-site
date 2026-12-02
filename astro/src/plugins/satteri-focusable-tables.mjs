/**
 * Sätteri hast plugin: make every markdown table focusable, so keyboard users can scroll a wide
 * table (WCAG 2.1.1). Which tables overflow depends on the screen, so every table gets a tab stop.
 */
export function focusableTables() {
  return () => ({
    name: 'focusable-tables',
    element: {
      filter: ['table'],
      visit(node, ctx) {
        if (node.properties?.tabIndex === undefined) ctx.setProperty(node, 'tabIndex', 0);
      },
    },
  });
}
