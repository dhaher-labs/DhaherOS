import type { Campus, CatalogData, Claim } from "./types";

export type ClaimCitation = {
  key: string;
  label: string;
  publisher: string;
  url: string;
  checkedAt: string | null;
  documentDate: string | null;
  status: string;
};

export function claimIsDisplayable(claim: Claim<unknown> | null | undefined): boolean;
export function claimCitations(claim: Claim<unknown> | null | undefined, label: string): ClaimCitation[];
export function flattenCatalog(catalog: CatalogData): Campus[];
