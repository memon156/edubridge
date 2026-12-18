import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { evaluateFormula, FORMULAS } from '../data/formulas';
import { FormulasPage } from '../pages/modules/FormulasPage';

vi.mock('../context/EduContext', () => ({
  useEdu: () => ({
    t: (key: string) =>
      ({
        formulas: 'Formulas & Calculators',
        clear: 'Reset',
        allClasses: 'All Classes',
        class9: 'Class 9',
        class10: 'Class 10',
        allSubjects: 'All Subjects',
      }[key] ?? key),
  }),
}));

afterEach(() => {
  cleanup();
});

describe('evaluateFormula', () => {
  it('has a valid formula entry and evaluates defaults cleanly for all 13 calculators', () => {
    expect(FORMULAS).toHaveLength(13);
    for (const formula of FORMULAS) {
      const defaults: Record<string, number> = {};
      for (const v of formula.variables) {
        defaults[v.symbol] = v.defaultValue;
      }
      const res = evaluateFormula(formula.calculatorType, defaults);
      expect(res.primaryLabel.length).toBeGreaterThan(0);
      expect(res.primaryValue.length).toBeGreaterThan(0);
      expect(res.breakdown.length).toBeGreaterThan(0);
    }
  });

  it('computes Newton Second Law, Ohm Law, Average Speed, Kinetic Energy, Wave Speed, and Kinematics', () => {
    expect(evaluateFormula('newton-second', { m: 5, a: 3 }).primaryValue).toBe('15 N');
    const ohm = evaluateFormula('ohms-law', { I: 2, R: 6 });
    expect(ohm.primaryValue).toBe('12 V');
    expect(ohm.breakdown[1]).toContain('24 W');
    expect(evaluateFormula('average-speed', { d: 150, t: 10 }).primaryValue).toBe('15 m/s');
    expect(evaluateFormula('kinetic-energy', { m: 4, v: 5 }).primaryValue).toBe('50 J');
    expect(evaluateFormula('wave-speed', { f: 440, 'λ': 0.78 }).primaryValue).toBe('343.2 m/s');
    const kin = evaluateFormula('kinematics-velocity', { u: 10, a: 4, t: 5 });
    expect(kin.primaryValue).toBe('30 m/s');
    expect(kin.breakdown[1]).toContain('100 m');
  });

  it('computes Geometry, Stoichiometry, Photosynthesis, and Respiration accurately', () => {
    expect(evaluateFormula('pythagoras', { a: 3, b: 4 }).primaryValue).toBe('5 cm');
    expect(evaluateFormula('triangle-area', { b: 10, h: 6 }).primaryValue).toBe('30 cm²');
    expect(evaluateFormula('moles', { m: 36, M: 18 }).primaryValue).toBe('2 mol');
    expect(evaluateFormula('photosynthesis', { CO2: 12 }).primaryValue).toContain('2 mol');
    expect(evaluateFormula('respiration', { C6H12O6: 2 }).primaryValue).toBe('72–76 mol ATP');
  });

  it('handles division-by-zero edge cases safely for speed, moles, and density', () => {
    expect(evaluateFormula('average-speed', { d: 100, t: 0 }).primaryValue).toContain('Undefined');
    expect(evaluateFormula('moles', { m: 36, M: 0 }).primaryValue).toContain('Undefined');
    expect(evaluateFormula('density', { m: 100, V: 0 }).primaryValue).toContain('Undefined');
    expect(evaluateFormula('density', { m: 270, V: 30 }).primaryValue).toBe('9 g/cm³');
  });

  it('solves quadratic equations across real, equal, complex, linear, and invalid branches', () => {
    expect(evaluateFormula('quadratic', { a: 1, b: -5, c: 6 }).primaryValue).toBe('x₁ = 3, x₂ = 2');
    expect(evaluateFormula('quadratic', { a: 1, b: -4, c: 4 }).primaryValue).toBe('x = 2');
    expect(evaluateFormula('quadratic', { a: 1, b: 0, c: 1 }).primaryValue).toBe('0 ± 1i');
    expect(evaluateFormula('quadratic', { a: 0, b: 2, c: -8 }).primaryValue).toBe('x = 4');
    expect(evaluateFormula('quadratic', { a: 0, b: 0, c: 5 }).primaryValue).toContain('Invalid');
  });
});

describe('FormulasPage component', () => {
  it('filters calculators by search query and updates live calculated output', () => {
    render(<FormulasPage />);

    const searchInput = screen.getByPlaceholderText(/Search formula, symbol, or topic/i);
    fireEvent.change(searchInput, { target: { value: 'Newton' } });

    expect(screen.getByText("Newton's Second Law of Motion")).toBeInTheDocument();
    expect(screen.queryByText('Quadratic Formula')).not.toBeInTheDocument();
    expect(screen.getByText('15 N')).toBeInTheDocument();

    const inputs = screen.getAllByRole('spinbutton');
    fireEvent.change(inputs[0], { target: { value: '10' } });
    expect(screen.getByText('30 N')).toBeInTheDocument();
  });
});
