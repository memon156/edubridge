import type { FormulaDefinition } from '../types/edu';

export interface FormulaEvalResult {
  primaryLabel: string;
  primaryValue: string;
  breakdown: string[];
}

export const FORMULAS: FormulaDefinition[] = [
  {
    id: 'f-newton-2',
    name: "Newton's Second Law of Motion",
    subject: 'physics',
    classLevel: '9',
    chapter: 'Dynamics',
    equation: 'F = m × a',
    plainDescription: 'Net force equals mass multiplied by acceleration.',
    workedExample: 'For m = 5 kg and a = 3 m/s², F = 5 × 3 = 15 N.',
    variables: [
      { symbol: 'm', name: 'Mass', unit: 'kg', defaultValue: 5, min: 0, step: 0.5 },
      { symbol: 'a', name: 'Acceleration', unit: 'm/s²', defaultValue: 3, step: 0.5 },
    ],
    calculatorType: 'newton-second',
  },
  {
    id: 'f-ohms-law',
    name: "Ohm's Law & Electrical Power",
    subject: 'physics',
    classLevel: '10',
    chapter: 'Current Electricity',
    equation: 'V = I × R  (P = V × I)',
    plainDescription: 'Voltage across a conductor equals current times resistance.',
    workedExample: 'For I = 2 A and R = 6 Ω, V = 12 V and P = 24 W.',
    variables: [
      { symbol: 'I', name: 'Current', unit: 'A', defaultValue: 2, min: 0, step: 0.5 },
      { symbol: 'R', name: 'Resistance', unit: 'Ω', defaultValue: 6, min: 0, step: 0.5 },
    ],
    calculatorType: 'ohms-law',
  },
  {
    id: 'f-avg-speed',
    name: 'Average Speed',
    subject: 'physics',
    classLevel: '9',
    chapter: 'Kinematics',
    equation: 'v = d / t',
    plainDescription: 'Average speed is total distance divided by elapsed time.',
    workedExample: '150 m in 10 s gives v = 15 m/s.',
    variables: [
      { symbol: 'd', name: 'Distance', unit: 'm', defaultValue: 150, min: 0, step: 1 },
      { symbol: 't', name: 'Time', unit: 's', defaultValue: 10, min: 0, step: 1 },
    ],
    calculatorType: 'average-speed',
  },
  {
    id: 'f-pythagoras',
    name: 'Pythagoras Theorem',
    subject: 'mathematics',
    classLevel: '9',
    chapter: 'Geometry',
    equation: 'c = √(a² + b²)',
    plainDescription: 'Computes the hypotenuse of a right-angled triangle from its two perpendicular sides.',
    workedExample: 'For a = 3 cm and b = 4 cm, c = 5 cm.',
    variables: [
      { symbol: 'a', name: 'Base', unit: 'cm', defaultValue: 3, min: 0, step: 0.5 },
      { symbol: 'b', name: 'Perpendicular', unit: 'cm', defaultValue: 4, min: 0, step: 0.5 },
    ],
    calculatorType: 'pythagoras',
  },
  {
    id: 'f-triangle-area',
    name: 'Area of a Triangle',
    subject: 'mathematics',
    classLevel: '9',
    chapter: 'Mensuration',
    equation: 'A = ½ × b × h',
    plainDescription: 'Area equals half the product of base and perpendicular height.',
    workedExample: 'For b = 10 cm and h = 6 cm, A = 30 cm².',
    variables: [
      { symbol: 'b', name: 'Base', unit: 'cm', defaultValue: 10, min: 0, step: 0.5 },
      { symbol: 'h', name: 'Height', unit: 'cm', defaultValue: 6, min: 0, step: 0.5 },
    ],
    calculatorType: 'triangle-area',
  },
  {
    id: 'f-moles',
    name: 'Mole Formula',
    subject: 'chemistry',
    classLevel: '9',
    chapter: 'Fundamentals of Chemistry',
    equation: 'n = m / M',
    plainDescription: 'Number of moles equals sample mass divided by molar mass.',
    workedExample: '36 g of H₂O (18 g/mol) equals 2 mol.',
    variables: [
      { symbol: 'm', name: 'Mass', unit: 'g', defaultValue: 36, min: 0, step: 1 },
      { symbol: 'M', name: 'Molar Mass', unit: 'g/mol', defaultValue: 18, min: 0, step: 1 },
    ],
    calculatorType: 'moles',
  },
  {
    id: 'f-photosynthesis',
    name: 'Photosynthesis Stoichiometry',
    subject: 'biology',
    classLevel: '9',
    chapter: 'Bioenergetics',
    equation: '6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂',
    plainDescription: 'Calculates glucose and oxygen yield from carbon dioxide moles.',
    workedExample: '12 mol CO₂ produces 2 mol glucose and 12 mol O₂.',
    variables: [
      { symbol: 'CO2', name: 'Carbon Dioxide', unit: 'mol', defaultValue: 12, min: 0, step: 1 },
    ],
    calculatorType: 'photosynthesis',
  },
  {
    id: 'f-respiration',
    name: 'Aerobic Respiration ATP Yield',
    subject: 'biology',
    classLevel: '9',
    chapter: 'Bioenergetics',
    equation: 'C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O + 36–38 ATP',
    plainDescription: 'Estimates theoretical ATP yield per mole of oxidized glucose.',
    workedExample: '2 mol glucose yields 72–76 mol ATP.',
    variables: [
      { symbol: 'C6H12O6', name: 'Glucose', unit: 'mol', defaultValue: 2, min: 0, step: 1 },
    ],
    calculatorType: 'respiration',
  },
  {
    id: 'f-kinetic-energy',
    name: 'Kinetic Energy',
    subject: 'physics',
    classLevel: '9',
    chapter: 'Work and Energy',
    equation: 'KE = ½ × m × v²',
    plainDescription: 'Energy possessed by a moving body due to its velocity.',
    workedExample: 'For m = 4 kg and v = 5 m/s, KE = 50 J.',
    variables: [
      { symbol: 'm', name: 'Mass', unit: 'kg', defaultValue: 4, min: 0, step: 0.5 },
      { symbol: 'v', name: 'Velocity', unit: 'm/s', defaultValue: 5, step: 0.5 },
    ],
    calculatorType: 'kinetic-energy',
  },
  {
    id: 'f-wave-speed',
    name: 'Wave Speed Equation',
    subject: 'physics',
    classLevel: '10',
    chapter: 'SHM and Waves',
    equation: 'v = f × λ',
    plainDescription: 'Speed of a wave equals its frequency times wavelength.',
    workedExample: 'For f = 440 Hz and λ = 0.78 m, v = 343.2 m/s.',
    variables: [
      { symbol: 'f', name: 'Frequency', unit: 'Hz', defaultValue: 440, min: 0, step: 1 },
      { symbol: 'λ', name: 'Wavelength', unit: 'm', defaultValue: 0.78, min: 0, step: 0.01 },
    ],
    calculatorType: 'wave-speed',
  },
  {
    id: 'f-quadratic',
    name: 'Quadratic Formula',
    subject: 'mathematics',
    classLevel: '10',
    chapter: 'Quadratic Equations',
    equation: 'x = (-b ± √(b² - 4ac)) / 2a',
    plainDescription: 'Finds real, equal, or complex roots of ax² + bx + c = 0.',
    workedExample: 'For x² - 5x + 6 = 0, roots are x₁ = 3, x₂ = 2.',
    variables: [
      { symbol: 'a', name: 'Coefficient a', unit: '', defaultValue: 1, step: 1 },
      { symbol: 'b', name: 'Coefficient b', unit: '', defaultValue: -5, step: 1 },
      { symbol: 'c', name: 'Constant c', unit: '', defaultValue: 6, step: 1 },
    ],
    calculatorType: 'quadratic',
  },
  {
    id: 'f-density',
    name: 'Density',
    subject: 'physics',
    classLevel: '9',
    chapter: 'Properties of Matter',
    equation: 'ρ = m / V',
    plainDescription: 'Mass per unit volume of a substance.',
    workedExample: '270 g occupying 30 cm³ has ρ = 9 g/cm³.',
    variables: [
      { symbol: 'm', name: 'Mass', unit: 'g', defaultValue: 270, min: 0, step: 1 },
      { symbol: 'V', name: 'Volume', unit: 'cm³', defaultValue: 30, min: 0, step: 1 },
    ],
    calculatorType: 'density',
  },
  {
    id: 'f-kinematics-vel',
    name: 'First Equation of Motion',
    subject: 'physics',
    classLevel: '9',
    chapter: 'Kinematics',
    equation: 'v = u + a × t',
    plainDescription: 'Calculates final velocity and displacement under uniform acceleration.',
    workedExample: 'For u = 10 m/s, a = 4 m/s², t = 5 s: v = 30 m/s and s = 100 m.',
    variables: [
      { symbol: 'u', name: 'Initial Velocity', unit: 'm/s', defaultValue: 10, step: 1 },
      { symbol: 'a', name: 'Acceleration', unit: 'm/s²', defaultValue: 4, step: 0.5 },
      { symbol: 't', name: 'Time', unit: 's', defaultValue: 5, min: 0, step: 0.5 },
    ],
    calculatorType: 'kinematics-velocity',
  },
];

function fmt(n: number): string {
  return Number.isInteger(n) ? String(n) : String(Number(n.toFixed(2)));
}

export function evaluateFormula(
  calculatorType: FormulaDefinition['calculatorType'],
  values: Record<string, number>
): FormulaEvalResult {
  switch (calculatorType) {
    case 'newton-second': {
      const m = Number(values.m) || 0;
      const a = Number(values.a) || 0;
      const f = m * a;
      return {
        primaryLabel: 'Force (F)',
        primaryValue: `${fmt(f)} N`,
        breakdown: [`F = m × a = ${fmt(m)} × ${fmt(a)} = ${fmt(f)} N`],
      };
    }
    case 'ohms-law': {
      const I = Number(values.I) || 0;
      const R = Number(values.R) || 0;
      const V = I * R;
      const P = V * I;
      return {
        primaryLabel: 'Voltage (V)',
        primaryValue: `${fmt(V)} V`,
        breakdown: [
          `V = I × R = ${fmt(I)} × ${fmt(R)} = ${fmt(V)} V`,
          `Power P = V × I = ${fmt(P)} W`,
        ],
      };
    }
    case 'average-speed': {
      const d = Number(values.d) || 0;
      const t = Number(values.t) || 0;
      if (t === 0) {
        return {
          primaryLabel: 'Average Speed (v)',
          primaryValue: 'Undefined (t = 0)',
          breakdown: ['Time cannot be zero in v = d / t.'],
        };
      }
      const v = d / t;
      return {
        primaryLabel: 'Average Speed (v)',
        primaryValue: `${fmt(v)} m/s`,
        breakdown: [`v = ${fmt(d)} / ${fmt(t)} = ${fmt(v)} m/s`, `In km/h: ${fmt(v * 3.6)} km/h`],
      };
    }
    case 'pythagoras': {
      const a = Number(values.a) || 0;
      const b = Number(values.b) || 0;
      const c = Math.sqrt(a * a + b * b);
      return {
        primaryLabel: 'Hypotenuse (c)',
        primaryValue: `${fmt(c)} cm`,
        breakdown: [`c² = ${fmt(a * a)} + ${fmt(b * b)} = ${fmt(a * a + b * b)}`, `c = √${fmt(a * a + b * b)} = ${fmt(c)} cm`],
      };
    }
    case 'triangle-area': {
      const b = Number(values.b) || 0;
      const h = Number(values.h) || 0;
      const area = 0.5 * b * h;
      return {
        primaryLabel: 'Area (A)',
        primaryValue: `${fmt(area)} cm²`,
        breakdown: [`A = ½ × ${fmt(b)} × ${fmt(h)} = ${fmt(area)} cm²`],
      };
    }
    case 'moles': {
      const m = Number(values.m) || 0;
      const M = Number(values.M) || 0;
      if (M === 0) {
        return {
          primaryLabel: 'Moles (n)',
          primaryValue: 'Undefined (M = 0)',
          breakdown: ['Molar mass must be greater than zero.'],
        };
      }
      const n = m / M;
      return {
        primaryLabel: 'Moles (n)',
        primaryValue: `${fmt(n)} mol`,
        breakdown: [`n = ${fmt(m)} / ${fmt(M)} = ${fmt(n)} mol`],
      };
    }
    case 'photosynthesis': {
      const co2 = Math.max(0, Number(values.CO2) || 0);
      const glucose = co2 / 6;
      return {
        primaryLabel: 'Glucose Yield',
        primaryValue: `${fmt(glucose)} mol C₆H₁₂O₆`,
        breakdown: [
          `Requires ${fmt(co2)} mol H₂O`,
          `Produces ${fmt(co2)} mol O₂`,
        ],
      };
    }
    case 'respiration': {
      const g = Math.max(0, Number(values.C6H12O6) || 0);
      return {
        primaryLabel: 'ATP Yield',
        primaryValue: `${fmt(g * 36)}–${fmt(g * 38)} mol ATP`,
        breakdown: [`Consumes ${fmt(g * 6)} mol O₂`, `Releases ${fmt(g * 6)} mol CO₂ & H₂O`],
      };
    }
    case 'kinetic-energy': {
      const m = Number(values.m) || 0;
      const v = Number(values.v) || 0;
      const ke = 0.5 * m * v * v;
      return {
        primaryLabel: 'Kinetic Energy (KE)',
        primaryValue: `${fmt(ke)} J`,
        breakdown: [`KE = ½ × ${fmt(m)} × ${fmt(v)}² = ${fmt(ke)} J`],
      };
    }
    case 'wave-speed': {
      const f = Number(values.f) || 0;
      const lambda = Number(values['λ']) || 0;
      const v = f * lambda;
      return {
        primaryLabel: 'Wave Speed (v)',
        primaryValue: `${fmt(v)} m/s`,
        breakdown: [`v = ${fmt(f)} × ${fmt(lambda)} = ${fmt(v)} m/s`],
      };
    }
    case 'quadratic': {
      const a = Number(values.a) || 0;
      const b = Number(values.b) || 0;
      const c = Number(values.c) || 0;
      if (a === 0) {
        if (b === 0) {
          return {
            primaryLabel: 'Roots',
            primaryValue: 'Invalid (a = 0, b = 0)',
            breakdown: ['Not a valid quadratic or linear equation.'],
          };
        }
        const x = -c / b;
        return {
          primaryLabel: 'Linear Root (a = 0)',
          primaryValue: `x = ${fmt(x)}`,
          breakdown: [`${fmt(b)}x + ${fmt(c)} = 0 ⇒ x = ${fmt(x)}`],
        };
      }
      const disc = b * b - 4 * a * c;
      if (disc > 0) {
        const sqrtD = Math.sqrt(disc);
        const x1 = (-b + sqrtD) / (2 * a);
        const x2 = (-b - sqrtD) / (2 * a);
        return {
          primaryLabel: 'Real Distinct Roots',
          primaryValue: `x₁ = ${fmt(x1)}, x₂ = ${fmt(x2)}`,
          breakdown: [`Δ = ${fmt(disc)} > 0`, `√Δ = ${fmt(sqrtD)}`],
        };
      }
      if (disc === 0) {
        const x = -b / (2 * a);
        return {
          primaryLabel: 'Real Equal Root',
          primaryValue: `x = ${fmt(x)}`,
          breakdown: ['Δ = 0 ⇒ repeated root'],
        };
      }
      const real = -b / (2 * a);
      const imag = Math.sqrt(Math.abs(disc)) / (2 * a);
      return {
        primaryLabel: 'Complex Conjugate Roots',
        primaryValue: `${fmt(real)} ± ${fmt(imag)}i`,
        breakdown: [`Δ = ${fmt(disc)} < 0`],
      };
    }
    case 'density': {
      const m = Number(values.m) || 0;
      const V = Number(values.V) || 0;
      if (V === 0) {
        return {
          primaryLabel: 'Density (ρ)',
          primaryValue: 'Undefined (V = 0)',
          breakdown: ['Volume cannot be zero in ρ = m / V.'],
        };
      }
      const rho = m / V;
      return {
        primaryLabel: 'Density (ρ)',
        primaryValue: `${fmt(rho)} g/cm³`,
        breakdown: [`ρ = ${fmt(m)} / ${fmt(V)} = ${fmt(rho)} g/cm³`],
      };
    }
    case 'kinematics-velocity': {
      const u = Number(values.u) || 0;
      const a = Number(values.a) || 0;
      const t = Number(values.t) || 0;
      const v = u + a * t;
      const s = u * t + 0.5 * a * t * t;
      return {
        primaryLabel: 'Final Velocity (v)',
        primaryValue: `${fmt(v)} m/s`,
        breakdown: [
          `v = ${fmt(u)} + (${fmt(a)} × ${fmt(t)}) = ${fmt(v)} m/s`,
          `Distance s = ut + ½at² = ${fmt(s)} m`,
        ],
      };
    }
  }
}
