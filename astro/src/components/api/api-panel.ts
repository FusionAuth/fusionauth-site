// request panel for API reference pages: a small fetch client plus a lazy schema browser

// spec JSON is untyped
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Schema = Record<string, any>;
interface Operation { method: string; path: string; operation: Schema; schemas: Record<string, Schema> }
interface Example { caption: string; code: string }
interface Saved { values: string[]; body: string; status?: string; response?: string }

const BODY_METHODS = ['POST', 'PUT', 'PATCH'];
// matches the class in ApiRail.astro
const RAIL_HEIGHT = 'h-[calc(100vh-var(--nav-offset)-3.5rem)]';
// same hues as the method on each API block, dark enough for the panel's light background
const METHOD_COLORS: Record<string, string> = {
  GET: 'text-sky-700 dark:text-sky-400',
  POST: 'text-green-700 dark:text-green-400',
  PUT: 'text-orange-700 dark:text-orange-400',
  PATCH: 'text-teal-700 dark:text-teal-400',
  DELETE: 'text-red-700 dark:text-red-400',
};
const JSON_CLASSES = {
  key: 'text-brand-blue-700 dark:text-brand-blue-300',
  string: 'text-green-700 dark:text-green-300',
  literal: 'text-orange-700 dark:text-orange-300',
};

const operations = new Map<string, Promise<Operation | null>>();
const loadOperation = (id: string) => {
  if (!operations.has(id)) {
    operations.set(id, fetch(`/docs/api-operations/${id}.json`).then(r => (r.ok ? r.json() : null)).catch(() => null));
  }
  return operations.get(id)!;
};

const el = <T extends HTMLElement>(tag: string, className = '', text = ''): T => {
  const node = document.createElement(tag) as T;
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
};

// [x] and [applicationId] in APIField names both become [] so schema paths can match them
const normalizeField = (name: string) => name.replace(/\[[^\]]*\]/g, '[]');

function schemaBrowser(schemas: Record<string, Schema>) {
  const fields = new Map<string, HTMLElement>();
  document.querySelectorAll<HTMLElement>('[data-field-name]').forEach(f => fields.set(normalizeField(f.dataset.fieldName!), f));

  const resolve = (s: Schema | undefined): Schema => (s?.$ref ? schemas[s.$ref.split('/').pop()] ?? {} : s ?? {});
  const refName = (s: Schema) => s?.$ref?.split('/').pop();

  const typeLabel = (s: Schema): string => {
    const r = resolve(s);
    if (r.type === 'array') return `array of ${typeLabel(r.items)}`;
    if (r.properties) return refName(s) ?? 'object';
    if (r.additionalProperties && typeof r.additionalProperties === 'object') return `map of ${typeLabel(r.additionalProperties)}`;
    if (r.enum) return refName(s) ?? 'enum';
    return [r.type ?? refName(s) ?? 'any', r.format].filter(Boolean).join(', ');
  };

  // the object whose properties a node expands to, through arrays and maps
  const expandsTo = (s: Schema): [Schema, string] | null => {
    const r = resolve(s);
    if (r.properties) return [r, ''];
    const items = r.type === 'array' ? r.items : typeof r.additionalProperties === 'object' ? r.additionalProperties : null;
    const inner = items && expandsTo(items);
    return inner ? [inner[0], `[]${inner[1]}`] : null;
  };

  const docLink = (name: string, path: string) => {
    const target = fields.get(path);
    if (!target) return el('code', 'font-mono text-xs', name);
    const link = el<HTMLButtonElement>('button', 'font-mono text-xs text-brand-blue-700 underline dark:text-brand-blue-300', name);
    link.type = 'button';
    link.title = `Go to the ${path} field description`;
    link.addEventListener('click', e => {
      e.preventDefault();
      const block = target.closest<HTMLElement>('.api-field') ?? target;
      block.tabIndex = -1;
      block.scrollIntoView({ block: 'center' });
      block.focus({ preventScroll: true });
    });
    return link;
  };

  const renderProperties = (schema: Schema, prefix: string): HTMLElement => {
    const list = el('ul', 'm-0 list-none space-y-1 border-l border-slate-200 pl-2 dark:border-slate-700');
    for (const [name, prop] of Object.entries<Schema>(schema.properties ?? {})) {
      const path = prefix + name;
      const item = el('li', 'm-0 p-0');
      const line = el('div', 'flex items-baseline gap-x-2');
      const label = el('span', 'flex min-w-0 flex-wrap items-baseline gap-x-2');
      const r = resolve(prop);
      label.append(docLink(name, normalizeField(path)), el('span', 'text-xs text-slate-500 dark:text-slate-400', typeLabel(prop)));
      if (schema.required?.includes(name)) label.append(el('span', 'text-xs text-red-700 dark:text-red-300', 'required'));
      line.append(label);
      const extra = el('div', 'pl-6 text-xs text-slate-600 dark:text-slate-400');
      if (prop.description ?? r.description) extra.append(el('p', 'm-0', prop.description ?? r.description));
      if (r.enum) extra.append(el('p', 'm-0 font-mono', `One of: ${r.enum.join(', ')}`));

      const child = expandsTo(prop);
      item.append(line, extra);
      if (child) {
        // a disclosure button beside the name, since the name can itself be a link to the field docs
        const toggle = el<HTMLButtonElement>('button', 'w-4 shrink-0 font-mono text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white', '+');
        toggle.type = 'button';
        toggle.setAttribute('aria-expanded', 'false');
        toggle.setAttribute('aria-label', `${name} properties`);
        line.prepend(toggle);
        let children: HTMLElement | null = null;
        toggle.addEventListener('click', () => {
          const expanded = toggle.getAttribute('aria-expanded') !== 'true';
          // children render on first expand, so recursive schemas stay finite
          if (!children) item.append(children = renderProperties(child[0], `${path}${child[1]}.`));
          children.hidden = !expanded;
          toggle.setAttribute('aria-expanded', String(expanded));
          toggle.textContent = expanded ? '-' : '+';
        });
      } else {
        line.prepend(el('span', 'w-4 shrink-0'));
      }
      list.append(item);
    }
    return list;
  };

  return (root: HTMLElement, schema: Schema | undefined) => {
    root.replaceChildren();
    const target = schema && expandsTo(schema);
    if (target) root.append(renderProperties(target[0], target[1] ? `${target[1]}.` : ''));
    return !!target;
  };
}


const jsonSchema = (content: Schema | undefined) => content?.['application/json']?.schema;
// the first 2xx response with a body, since some operations answer 201 or 202
const successContent = (responses: Schema | undefined) =>
  Object.entries<Schema>(responses ?? {}).find(([code, r]) => /^2\d\d$/.test(code) && r.content)?.[1].content;
const shellQuote = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

const curlCommand = (method: string, url: string, headers: Record<string, string>, data?: string) => {
  const lines = [`curl -X ${method} ${shellQuote(url)}`];
  for (const [name, value] of Object.entries(headers)) lines.push(`  -H ${shellQuote(`${name}: ${value}`)}`);
  if (data) lines.push(`  ${data}`);
  return lines.join(' \\\n');
};

// optional query segments on the page look like [&name={value}]
const withoutOptionalMarks = (uri: string) => uri.replace(/\[(&[^\]]*)\]/g, '$1');

// examples come from <JSON example="request|response">; adjacent blocks share the examples that follow them, up to the next block after an example
function examplesByBlock() {
  const groups = new Map<HTMLElement, { request: Example[]; response: Example[] }>();
  let group = { request: [] as Example[], response: [] as Example[] };
  let sawExample = false;
  document.querySelectorAll<HTMLElement>('[data-api-uri], .code-figure[data-api-example]').forEach(node => {
    if (node.dataset.apiUri) {
      if (sawExample) group = { request: [], response: [] };
      sawExample = false;
      groups.set(node, group);
      return;
    }
    sawExample = true;
    group[node.dataset.apiExample as 'request' | 'response']?.push({
      caption: node.querySelector('figcaption')?.textContent?.trim() ?? '',
      code: node.querySelector('pre')?.textContent?.trim() ?? '',
    });
  });
  return groups;
}

// storage can throw in private windows and with blocked site data
const stored = (store: () => Storage, key: string) => { try { return store().getItem(key); } catch { return null; } };
const store = (s: () => Storage, key: string, value: string) => { try { s().setItem(key, value); } catch { /* keep the value for this page only */ } };

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const JSON_TOKEN = /("(?:\\.|[^"\\])*")(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;

// pretty JSON with token colors, or the raw text when the body isn't JSON
function renderBody(pre: HTMLElement, text: string) {
  try {
    const pretty = JSON.stringify(JSON.parse(text), null, 2);
    pre.innerHTML = escapeHtml(pretty).replace(JSON_TOKEN, (match, string, colon) => {
      const type = string ? (colon ? 'key' : 'string') : 'literal';
      return `<span class="${JSON_CLASSES[type]}">${string ?? match}</span>${colon ?? ''}`;
    });
  } catch {
    pre.textContent = text || '(empty body)';
  }
  pre.hidden = false;
}

export function initApiPanel() {
  const rail = document.querySelector<HTMLElement>('[data-api-rail]');
  const panel = rail?.querySelector<HTMLElement>('[data-api-panel]');
  if (!rail || !panel) return;

  const toc = rail.querySelector<HTMLElement>('[data-api-toc]')!;
  const fieldTemplate = rail.querySelector<HTMLTemplateElement>('[data-api-field-template]')!;
  const form = panel.querySelector<HTMLFormElement>('[data-api-form]')!;
  // the panel may sit in the dialog, outside the rail
  const q = <T extends HTMLElement>(sel: string) => rail.querySelector<T>(sel) ?? panel.querySelector<T>(sel)!;
  const server = form.elements.namedItem('server') as HTMLInputElement;
  const authorization = form.elements.namedItem('authorization') as HTMLInputElement;
  const tenant = form.elements.namedItem('tenant') as HTMLInputElement;
  const body = form.elements.namedItem('body') as HTMLTextAreaElement;
  const status = q('[data-api-status]');
  const announce = q('[data-api-announce]');
  const switcher = q<HTMLButtonElement>('[data-api-switch]');
  const response = q<HTMLPreElement>('[data-api-response]');
  const error = q('[data-api-error]');
  const requestSchema = q<HTMLDetailsElement>('[data-api-request-schema]');
  const responseSchema = q<HTMLDetailsElement>('[data-api-response-schema]');
  const requestSelect = q<HTMLSelectElement>('#api-request-example');
  const responseSelect = q<HTMLSelectElement>('#api-response-example');
  const blocks = [...document.querySelectorAll<HTMLElement>('[data-api-uri]')];
  const examples = examplesByBlock();
  const triggerFor = (block: HTMLElement) => block.querySelector<HTMLButtonElement>('.api-try-it') ?? undefined;

  // the key lives in session storage so it leaves with the tab
  server.value = stored(() => localStorage, 'fa-api-server') ?? server.value;
  tenant.value = stored(() => localStorage, 'fa-api-tenant') ?? '';
  authorization.value = stored(() => sessionStorage, 'fa-api-authorization') ?? '';
  server.addEventListener('change', () => store(() => localStorage, 'fa-api-server', server.value));
  tenant.addEventListener('change', () => store(() => localStorage, 'fa-api-tenant', tenant.value));
  authorization.addEventListener('change', () => store(() => sessionStorage, 'fa-api-authorization', authorization.value));

  // connection settings stay open until the reader has a key, then fold into a one-line summary
  const connection = q<HTMLDetailsElement>('[data-api-connection]');
  const connectionSummary = q('[data-api-connection-summary]');
  const summarize = () => {
    let host = server.value;
    try { host = new URL(server.value).host; } catch { /* show the raw value */ }
    connectionSummary.textContent = `${host}${authorization.value ? ', key set' : ', no key'}`;
  };
  form.addEventListener('change', summarize);
  summarize();
  connection.open = !authorization.value;

  let current: { key: string; block: HTMLElement; method: string; uri: string; contentType: string } | null = null;
  let dialog: HTMLDialogElement | null = null;
  let token = 0;
  // what the reader typed per operation, so switching operations loses nothing
  const saved = new Map<string, Saved>();
  const paramInputs = () => [...panel.querySelectorAll<HTMLInputElement>('input[data-param]')];
  const save = (changes: Partial<Saved> = {}) => {
    if (!current) return;
    const previous = saved.get(current.key);
    saved.set(current.key, { ...previous, values: paramInputs().map(i => i.value), body: body.value, ...changes });
  };
  form.addEventListener('input', () => save());

  let requestExamples: Example[] = [];
  let responseExamples: Example[] = [];
  const fillExamples = (block: HTMLElement) => {
    ({ request: requestExamples, response: responseExamples } = examples.get(block) ?? { request: [], response: [] });
    requestSelect.replaceChildren(...requestExamples.map((example, i) => new Option(example.caption, String(i))));
    responseSelect.replaceChildren(...responseExamples.map((example, i) => new Option(example.caption, String(i))));
    q('[data-api-response-examples]').hidden = responseExamples.length === 0;
  };
  q('[data-api-insert]').addEventListener('click', () => {
    body.value = requestExamples[Number(requestSelect.value)]?.code ?? '';
    save();
    body.focus();
  });
  const showResponseExample = () => {
    const example = responseExamples[Number(responseSelect.value)];
    if (!example) return;
    status.textContent = 'Showing an example response. No request sent.';
    renderBody(response, example.code);
  };
  responseSelect.addEventListener('change', showResponseExample);

  const paramInput = (container: HTMLElement, kind: string, index: number, name: string, value = '', description = '') => {
    const field = fieldTemplate.content.firstElementChild!.cloneNode(true) as HTMLElement;
    const label = field.querySelector('label')!;
    const input = field.querySelector('input')!;
    const help = field.querySelector('p')!;
    const id = `api-${kind}-${index}`;
    label.htmlFor = id;
    label.textContent = name;
    Object.assign(input, { id, name, value });
    input.dataset.param = kind;
    if (description) {
      help.id = `${id}-help`;
      help.textContent = description;
      help.hidden = false;
      input.setAttribute('aria-describedby', help.id);
    }
    container.append(field);
  };

  // wide screens show the panel in the rail; narrow screens open it in a modal dialog
  const railVisible = () => rail.offsetParent !== null;
  const show = () => {
    if (railVisible()) {
      if (dialog?.contains(panel)) rail.append(panel);
      toc.hidden = true;
      panel.classList.add(RAIL_HEIGHT);
      panel.hidden = false;
    } else {
      if (!dialog) {
        dialog = document.createElement('dialog');
        dialog.className = 'm-auto max-h-[calc(100dvh-2rem)] w-[min(32rem,calc(100vw-2rem))] rounded-lg bg-white p-4 shadow-2xl dark:bg-slate-900 backdrop:bg-black/40';
        dialog.setAttribute('aria-labelledby', 'api-panel-title');
        // esc and the backdrop close the dialog natively or here, both through close()
        dialog.addEventListener('close', () => close());
        dialog.addEventListener('click', e => {
          // clicks on the dialog's own padding also target the dialog, so test the point
          const r = dialog!.getBoundingClientRect();
          if (e.target === dialog && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) close();
        });
        document.body.append(dialog);
      }
      // the dialog scrolls as a whole, so the request body keeps its height
      panel.classList.remove(RAIL_HEIGHT);
      dialog.append(panel);
      panel.hidden = false;
      if (!dialog.open) dialog.showModal();
    }
    q('#api-panel-title').focus();
  };

  const setActive = (block: HTMLElement | undefined) => {
    blocks.forEach(b => {
      b.toggleAttribute('data-active', b === block);
      triggerFor(b)?.setAttribute('aria-expanded', String(b === block));
    });
  };

  function close() {
    if (!current) return;
    const trigger = triggerFor(current.block);
    current = null;
    setActive(undefined);
    switcher.hidden = true;
    if (dialog?.open) dialog.close();
    if (dialog?.contains(panel)) rail.append(panel);
    panel.hidden = true;
    toc.hidden = false;
    trigger?.focus({ preventScroll: true });
  }

  const open = async (block: HTMLElement) => {
    const method = block.dataset.apiMethod!;
    const uri = withoutOptionalMarks(block.dataset.apiUri!);
    const key = `${method} ${uri}`;
    const run = ++token;
    const [path, query = ''] = uri.split('?');
    const methodLabel = q('[data-api-title-method]');
    methodLabel.textContent = method;
    methodLabel.className = `font-semibold ${METHOD_COLORS[method] ?? ''}`;
    q('[data-api-title-uri]').textContent = uri;
    q<HTMLAnchorElement>('[data-api-title-link]').href = `#${block.id}`;
    fillExamples(block);
    error.textContent = '';

    const pathFields = q('[data-api-path-fields]');
    pathFields.replaceChildren();
    const pathNames = [...path.matchAll(/\{([^}]+)\}/g)].map(m => m[1]);
    pathNames.forEach((name, i) => paramInput(pathFields, 'path', i, name));
    q('[data-api-path]').hidden = pathNames.length === 0;
    q('[data-api-query-fields]').replaceChildren();

    current = { key, block, method, uri, contentType: 'application/json' };
    setActive(block);
    switcher.hidden = true;
    show();

    const spec = block.dataset.apiOp ? await loadOperation(block.dataset.apiOp) : null;
    if (run !== token) return;
    const operation = spec?.operation ?? {};
    const specParams: Schema[] = operation.parameters ?? [];

    // the URI on the page names the query variant; without one, offer every query parameter in the spec
    const queryFields = q('[data-api-query-fields]');
    const pageQuery = [...new URLSearchParams(query)];
    const queryParams = pageQuery.length > 0
      ? pageQuery.map(([name, value]) => [name, /^\{.*\}$/.test(value) ? '' : value])
      : specParams.filter(p => p.in === 'query').map(p => [p.name, '']);
    queryParams.forEach(([name, value], i) => {
      paramInput(queryFields, 'query', i, name, value, specParams.find(p => p.in === 'query' && p.name === name)?.description);
    });
    q('[data-api-query]').hidden = queryParams.length === 0;

    const requestContent = operation.requestBody?.content;
    current.contentType = requestContent ? Object.keys(requestContent)[0] : 'application/json';
    q('[data-api-body]').hidden = !(spec ? requestContent : BODY_METHODS.includes(method));
    q('[data-api-request-examples]').hidden = requestExamples.length === 0 || current.contentType !== 'application/json';

    const state = saved.get(key);
    if (state) paramInputs().forEach((input, i) => { input.value = state.values[i] ?? input.value; });
    body.value = state?.body ?? '';
    if (state?.status) {
      status.textContent = state.status;
      renderBody(response, state.response ?? '');
    } else if (responseExamples.length > 0) {
      showResponseExample();
    } else {
      status.textContent = 'No request sent.';
      response.hidden = true;
    }

    const browse = schemaBrowser(spec?.schemas ?? {});
    requestSchema.open = false;
    requestSchema.hidden = !browse(requestSchema.querySelector('[data-api-schema-root]')!, jsonSchema(requestContent));
    responseSchema.open = false;
    responseSchema.hidden = !browse(responseSchema.querySelector('[data-api-schema-root]')!, jsonSchema(successContent(operation.responses)));
  };

  const buildRequest = () => {
    const missing: string[] = [];
    let path = current!.uri.split('?')[0];
    panel.querySelectorAll<HTMLInputElement>('input[data-param="path"]').forEach(input => {
      if (!input.value.trim()) missing.push(input.name);
      path = path.replace(`{${input.name}}`, encodeURIComponent(input.value.trim()));
    });
    const params = new URLSearchParams();
    panel.querySelectorAll<HTMLInputElement>('input[data-param="query"]').forEach(input => {
      if (input.value) params.append(input.name, input.value);
    });
    const url = `${server.value.replace(/\/+$/, '')}${path}${params.toString() ? `?${params}` : ''}`;
    const headers: Record<string, string> = {};
    if (authorization.value) headers.Authorization = authorization.value;
    if (tenant.value) headers['X-FusionAuth-TenantId'] = tenant.value;
    const payload = !q('[data-api-body]').hidden && body.value.trim() ? body.value : undefined;
    if (payload) headers['Content-Type'] = current!.contentType;
    return { url, headers, payload, missing };
  };

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!current) return;
    const { key } = current;
    const { url, headers, payload, missing } = buildRequest();
    if (missing.length > 0) {
      error.textContent = `Enter a value for ${missing.join(', ')}.`;
      panel.querySelector<HTMLInputElement>(`input[data-param="path"][name="${missing[0]}"]`)?.focus();
      return;
    }
    error.textContent = '';
    status.textContent = 'Sending request...';
    announce.textContent = '';
    response.hidden = true;
    const started = performance.now();
    try {
      const res = await fetch(url, { method: current.method, headers, body: payload });
      const text = await res.text();
      const result = `${res.status} ${res.statusText} in ${Math.round(performance.now() - started)} ms`;
      // the reader may have moved to another operation while the request ran
      saved.set(key, { values: [], body: '', ...saved.get(key), status: result, response: text });
      connection.open = false;
      if (current?.key !== key) return;
      status.textContent = result;
      announce.textContent = `Response ${result}`;
      renderBody(response, text);
    } catch {
      if (current?.key !== key) return;
      status.textContent = 'The request failed without a response. Check the server URL and the CORS configuration.';
      announce.textContent = status.textContent;
    }
  });

  const copyText = async (button: HTMLButtonElement, text: string) => {
    const label = button.textContent;
    try {
      await navigator.clipboard.writeText(text);
      button.textContent = 'Copied';
    } catch {
      button.textContent = 'Copy failed';
    }
    setTimeout(() => { button.textContent = label; }, 2000);
  };

  q('[data-api-curl]').addEventListener('click', e => {
    if (!current) return;
    const { url, headers, payload } = buildRequest();
    copyText(e.currentTarget as HTMLButtonElement, curlCommand(current.method, url, headers, payload && `--data-raw ${shellQuote(payload)}`));
  });

  q('[data-api-close]').addEventListener('click', close);
  // esc in the rail; the dialog handles its own
  panel.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !dialog?.open) close();
  });
  q<HTMLAnchorElement>('[data-api-title-link]').addEventListener('click', e => {
    if (!current) return;
    e.preventDefault();
    const { block } = current;
    if (dialog?.open) close();
    block.scrollIntoView({ block: 'start' });
  });

  blocks.forEach(block => {
    const trigger = triggerFor(block);
    // the operation file is small, so start fetching on intent
    const prefetch = () => block.dataset.apiOp && loadOperation(block.dataset.apiOp);
    trigger?.addEventListener('pointerenter', prefetch, { once: true });
    trigger?.addEventListener('focus', prefetch, { once: true });
    trigger?.addEventListener('click', () => (current?.block === block ? close() : open(block)));
  });

  // when the open operation leaves the viewport, offer the one in view instead of switching under the reader
  let offered: HTMLElement | undefined;
  switcher.addEventListener('click', () => { if (offered) open(offered); });
  const offerSwitch = () => {
    if (!current || !railVisible()) return;
    const { top, bottom } = current.block.getBoundingClientRect();
    const line = window.innerHeight * 0.4;
    offered = top < window.innerHeight && bottom > 0 ? undefined : blocks.filter(b => b.getBoundingClientRect().top < line).pop() ?? blocks[0];
    if (offered === current.block) offered = undefined;
    switcher.hidden = !offered;
    if (offered) switcher.textContent = `Switch to ${offered.dataset.apiMethod} ${withoutOptionalMarks(offered.dataset.apiUri!)}`;
  };
  let ticking = false;
  window.addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { ticking = false; offerSwitch(); });
  }, { passive: true });
}
