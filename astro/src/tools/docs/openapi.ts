// shared by the API component and the per-operation JSON endpoint

// build pathnames end in .html, and the API index renders as /docs/apis.html
export const isApiPath = (pathname: string) => /^\/docs\/apis(\/|$)/.test(pathname.replace(/\.html$/, ''));

// strip the query and trailing slash; params become {p} so {logId} in MDX matches {auditLogId} in the spec
export function operationId(method: string, path: string): string {
  const clean = path.split('?')[0].replace(/\/+$/, '').replace(/\{[^}]+\}/g, '{p}');
  return `${method}-${clean.replace(/[^a-zA-Z0-9]/g, '-')}`.toLowerCase();
}

// spec JSON is untyped
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

function findRefs(obj: Json, refs = new Set<string>()): Set<string> {
  if (!obj || typeof obj !== 'object') return refs;
  if (Array.isArray(obj)) {
    for (const item of obj) findRefs(item, refs);
  } else {
    if (typeof obj['$ref'] === 'string') refs.add(obj['$ref']);
    for (const key in obj) findRefs(obj[key], refs);
  }
  return refs;
}

// only the schemas one operation reaches, following nested refs
export function usedSchemas(operation: Json, schemas: Record<string, Json>): Record<string, Json> {
  const used: Record<string, Json> = {};
  const queue = [...findRefs(operation)];
  while (queue.length > 0) {
    const name = queue.shift()!.replace('#/components/schemas/', '');
    if (used[name] || !schemas[name]) continue;
    used[name] = schemas[name];
    queue.push(...findRefs(schemas[name]));
  }
  return used;
}
