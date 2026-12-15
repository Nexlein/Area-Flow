// Reads about.json for the builder: which Services offer a trigger or a reaction, and what a node type declares, in the user's language.
import type { paths } from '../../shared/api/schema.d.ts';
import type { Locale } from '../../shared/i18n/i18n.tsx';

/** The catalogue the server serves at `GET /about.json`, typed by its OpenAPI. */
export type About = paths['/about.json']['get']['responses'][200]['content']['application/json'];
export type CatalogueService = About['services'][number];
/** An Action or a REAction: what a block of the builder is made of. */
export type CatalogueNode = CatalogueService['actions'][number];
export type CatalogueParam = CatalogueNode['params'][string];
export type Text = CatalogueNode['label'];

/** A block starts a workflow (a trigger holds an Action) or continues it (a reaction holds a REAction). */
export type Kind = 'trigger' | 'reaction';

/** The text in the current language. */
export function localized(text: Text, locale: Locale): string {
  return text[locale];
}

/** The Services that declare at least one node of this kind: a Service with only Actions is never offered for a reaction. */
export function servicesFor(about: About, kind: Kind): CatalogueService[] {
  return about.services.filter((service) => nodesOfKind(service, kind).length > 0);
}

/** A Service's nodes of one kind, in declaration order. */
export function nodesOfKind(service: CatalogueService, kind: Kind): CatalogueNode[] {
  return kind === 'trigger' ? service.actions : service.reactions;
}

/** The Service of a node type (`<service id>.<name>`), or `undefined` when the catalogue has no such Service. */
export function serviceOf(about: About, type: string): CatalogueService | undefined {
  const id = type.split('.')[0];
  return about.services.find((service) => service.id === id);
}

/** The declaration of a node type, whichever kind it is. */
export function findNode(about: About, type: string): CatalogueNode | undefined {
  const service = serviceOf(about, type);
  return [...(service?.actions ?? []), ...(service?.reactions ?? [])].find(
    (node) => node.id === type,
  );
}
