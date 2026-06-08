// src/models/Author.ts

export interface Author {
  id: string;          // OpenAlex ID (e.g., "A500000000")
  displayName: string;
  orcid?: string;
}

export interface Institution {
  id: string;          // OpenAlex ID (e.g., "I136199984")
  displayName: string;
  countryCode?: string;
}

export interface AuthorShip {
  author: Author;
  authorPosition: 'first' | 'middle' | 'last' | 'any';
  institutions: Institution[];
}
