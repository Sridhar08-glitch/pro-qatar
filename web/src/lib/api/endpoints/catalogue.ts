import { api } from "../client";
import { results } from "../mappers";
import type { Authority, Bundle, CataloguePayload, Category, DocumentType, Flow, Lifecycles, Page, Service } from "../types";

/**
 * The whole catalogue in memory (116 services, categories, bundles, lifecycles, flows, document types): small enough that
 * search, filters and favourites are instant. Contract: GET /catalogue/{categories,authorities,services,bundles,lifecycles,document-types,flows}/.
 */
export async function getCatalogue(signal?: AbortSignal): Promise<CataloguePayload> {
  const o = { anonymous: true, signal } as const;
  const [authorities, categories, services, bundles, lifecycles, documentTypes, flows] = await Promise.all([
    api<Authority[] | Page<Authority>>("/catalogue/authorities/", o),
    api<Category[] | Page<Category>>("/catalogue/categories/", o),
    api<Page<Service> | Service[]>("/catalogue/services/", { ...o, query: { page_size: 200 } }),
    api<Bundle[] | Page<Bundle>>("/catalogue/bundles/", o),
    api<Lifecycles>("/catalogue/lifecycles/", o),
    api<DocumentType[] | Page<DocumentType>>("/catalogue/document-types/", o),
    api<Flow[] | Page<Flow>>("/catalogue/flows/", o),
  ]);
  return {
    authorities: results(authorities),
    categories: results(categories),
    services: results(services),
    bundles: results(bundles),
    lifecycles,
    document_types: results(documentTypes),
    flows: results(flows),
  };
}
