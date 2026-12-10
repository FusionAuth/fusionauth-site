import { getCollection } from 'astro:content';
import { usedSchemas } from 'src/tools/docs/openapi';

// one file per operation, fetched by the API request panel when a reader opens the operation
export async function getStaticPaths() {
  const entries = await getCollection('api-endpoints');
  const schemas = entries.find(e => e.id === 'base-spec')?.data.components?.schemas ?? {};
  return entries
    .filter(e => e.id !== 'base-spec')
    .map(e => ({
      params: { id: e.id },
      props: { body: { method: e.data.method, path: e.data.path, operation: e.data.operation, schemas: usedSchemas(e.data.operation, schemas) } },
    }));
}

export function GET({ props }) {
  return new Response(JSON.stringify(props.body), { headers: { 'Content-Type': 'application/json' } });
}
