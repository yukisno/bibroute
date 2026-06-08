// src/models/CitationEdge.ts

export interface CitationEdge {
  id: string;                    // unique edge key: `${citingWorkId}->${citedWorkId}`
  citingWorkId: string;          // ID of the paper doing the citing
  citedWorkId: string;           // ID of the paper being cited
}
