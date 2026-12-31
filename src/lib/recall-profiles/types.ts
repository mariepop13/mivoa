export type RecallConcept = readonly [id: string, searchToken: string, matcher: RegExp];

export interface RecallProfile {
  concepts: readonly RecallConcept[];
  optOut: RegExp;
  contrast: RegExp;
  independentClause: RegExp;
  coordination: RegExp;
  rewriteSearch: (text: string) => string;
  rewriteTokens?: (text: string) => string;
}
