// auto-imported into every MDX file; astro.config.ts builds the imports from this map, editors read the type
type Components = {
  APIField: typeof import('src/components/api/APIField.astro').default;
  APIBlock: typeof import('src/components/api/APIBlock.astro').default;
  API: typeof import('src/components/api/API.astro').default;
  AvailableSince: typeof import('src/components/api/AvailableSince.astro').default;
  DeprecatedSince: typeof import('src/components/api/DeprecatedSince.astro').default;
  FusionAuthVersion: typeof import('src/components/FusionAuthVersion.astro').default;
  RemovedSince: typeof import('src/components/api/RemovedSince.astro').default;
  JSON: typeof import('src/components/JSON.astro').default;
  Breadcrumb: typeof import('src/components/Breadcrumb.astro').default;
  Aside: typeof import('src/components/Aside.astro').default;
  LocalValue: typeof import('src/components/LocalValue/LocalValue.astro').default;
  PlanBlurb: typeof import('src/components/plan/PlanBlurb.astro').default;
  PlanBlurbApi: typeof import('src/components/plan/PlanBlurbApi.astro').default;
  If: typeof import('src/components/If.astro').default;
  Icon: typeof import('src/components/icon/Icon.astro').default;
  IconButton: typeof import('src/components/IconButton.astro').default;
  ChildCards: typeof import('astro-better-cards/ChildCards.astro').default;
  Card: typeof import('astro-better-cards/Card.astro').default;
  CardGrid: typeof import('astro-better-cards/CardGrid.astro').default;
  ExtractedCode: typeof import('astro-better-code-snippet-extractor/ExtractedCode.astro').default;
  Tabs: typeof import('astro-better-tabs/Tabs.astro').default;
  TabItem: typeof import('astro-better-tabs/TabItem.astro').default;
  AgentPrompt: typeof import('astro-better-code-blocks/AgentPrompt.astro').default;
  Details: typeof import('astro-better-details/Details.astro').default;
  Steps: typeof import('astro-better-steps').Steps;
  Table: typeof import('astro-better-tables/Table.astro').default;
  Screenshot: typeof import('astro-better-declarative-screenshots/Screenshot.astro').default;
  Highlight: typeof import('astro-better-declarative-screenshots/Highlight.astro').default;
  MarkdownOnly: typeof import('astro-better-gen-markdown-pages/MarkdownOnly.astro').default;
};

declare global {
  type MDXProvidedComponents = Components;
}

export {};
