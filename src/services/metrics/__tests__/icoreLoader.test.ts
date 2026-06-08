// src/services/metrics/__tests__/icoreLoader.test.ts
import { describe, it, expect } from 'vitest';
import { normalizeIcoreRank } from '../icoreLoader';

describe('ICORE Rank Normalization Unit Tests', () => {
  it('should map A* to score 5', () => {
    const result = normalizeIcoreRank('A*');
    expect(result.rank).toBe('A*');
    expect(result.score).toBe(5);
  });

  it('should map A to score 4', () => {
    const result = normalizeIcoreRank('A');
    expect(result.rank).toBe('A');
    expect(result.score).toBe(4);
  });

  it('should map B and Australasian B to score 3', () => {
    const resultB = normalizeIcoreRank('B');
    expect(resultB.rank).toBe('B');
    expect(resultB.score).toBe(3);

    const resultAusB = normalizeIcoreRank('Australasian B');
    expect(resultAusB.rank).toBe('B');
    expect(resultAusB.score).toBe(3);
  });

  it('should map C and Australasian C to score 2', () => {
    const resultC = normalizeIcoreRank('C');
    expect(resultC.rank).toBe('C');
    expect(resultC.score).toBe(2);

    const resultAusC = normalizeIcoreRank('Australasian C');
    expect(resultAusC.rank).toBe('C');
    expect(resultAusC.score).toBe(2);
  });

  it('should map National and Regional grades to score 2', () => {
    const resultNat1 = normalizeIcoreRank('National: USA');
    expect(resultNat1.rank).toBe('National/Regional');
    expect(resultNat1.score).toBe(2);

    const resultNat2 = normalizeIcoreRank('National: China');
    expect(resultNat2.rank).toBe('National/Regional');
    expect(resultNat2.score).toBe(2);

    const resultReg = normalizeIcoreRank('Regional: Scandinavia');
    expect(resultReg.rank).toBe('National/Regional');
    expect(resultReg.score).toBe(2);
  });

  it('should map unranked or merged entries to score 0', () => {
    const resultUn = normalizeIcoreRank('Unranked');
    expect(resultUn.rank).toBe('Unranked');
    expect(resultUn.score).toBe(0);

    const resultMerge = normalizeIcoreRank('unranked: merged');
    expect(resultMerge.rank).toBe('Unranked');
    expect(resultMerge.score).toBe(0);

    const resultJournal = normalizeIcoreRank('Journal Published');
    expect(resultJournal.rank).toBe('Unranked');
    expect(resultJournal.score).toBe(0);
  });
});
