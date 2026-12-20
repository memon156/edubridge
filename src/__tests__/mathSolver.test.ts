import { describe, expect, it } from 'vitest';
import { solveLinearEquation, solvePythagoras, solveQuadraticEquation } from '../utils/mathSolver';

describe('mathSolver', () => {
  describe('solveLinearEquation', () => {
    it('solves 2x + 3 = 11 step by step and verifies x = 4', () => {
      const res = solveLinearEquation(2, 3, 11);
      expect(res.answer).toBe('x = 4');
      expect(res.verified).toBe(true);
      expect(res.steps.length).toBeGreaterThanOrEqual(3);
      expect(res.verification).toContain('11 = 11');
    });

    it('handles negative solutions accurately', () => {
      const res = solveLinearEquation(3, 9, 0);
      expect(res.answer).toBe('x = -3');
      expect(res.verified).toBe(true);
    });

    it('handles a = 0 no-solution case clearly', () => {
      const res = solveLinearEquation(0, 5, 10);
      expect(res.answer).toBe('No solution');
      expect(res.verified).toBe(false);
      expect(res.error).toBeTruthy();
    });

    it('handles a = 0 infinite-solutions case', () => {
      const res = solveLinearEquation(0, 5, 5);
      expect(res.answer).toBe('Infinitely many solutions');
      expect(res.verified).toBe(true);
    });
  });

  describe('solveQuadraticEquation', () => {
    it('solves x² - 5x + 6 = 0 with positive discriminant and verifies roots', () => {
      const res = solveQuadraticEquation(1, -5, 6);
      expect(res.answer).toBe('x₁ = 3, x₂ = 2');
      expect(res.verified).toBe(true);
      expect(res.steps.some((s) => s.includes('Δ = b² - 4ac'))).toBe(true);
    });

    it('solves repeated root when discriminant is zero', () => {
      const res = solveQuadraticEquation(1, -4, 4);
      expect(res.answer).toBe('x = 2');
      expect(res.verified).toBe(true);
      expect(res.title).toContain('Repeated');
    });

    it('solves complex conjugate roots when discriminant is negative', () => {
      const res = solveQuadraticEquation(1, 2, 5);
      expect(res.answer).toBe('x = -1 ± 2i');
      expect(res.verified).toBe(true);
      expect(res.title).toContain('Complex');
    });

    it('falls back to linear when a = 0', () => {
      const res = solveQuadraticEquation(0, 2, -8);
      expect(res.answer).toBe('x = 4');
      expect(res.verified).toBe(true);
    });
  });

  describe('solvePythagoras', () => {
    it('finds hypotenuse c for 3-4-5 triangle and verifies', () => {
      const res = solvePythagoras({ find: 'c', a: 3, b: 4 });
      expect(res.answer).toBe('c = 5');
      expect(res.verified).toBe(true);
      expect(res.steps.length).toBeGreaterThanOrEqual(4);
    });

    it('finds missing side a given b and c', () => {
      const res = solvePythagoras({ find: 'a', b: 12, c: 13 });
      expect(res.answer).toBe('a = 5');
      expect(res.verified).toBe(true);
    });

    it('finds missing side b given a and c', () => {
      const res = solvePythagoras({ find: 'b', a: 6, c: 10 });
      expect(res.answer).toBe('b = 8');
      expect(res.verified).toBe(true);
    });

    it('rejects hypotenuse shorter than or equal to a leg', () => {
      const res = solvePythagoras({ find: 'a', b: 10, c: 8 });
      expect(res.verified).toBe(false);
      expect(res.error).toContain('Hypotenuse');
    });
  });
});
