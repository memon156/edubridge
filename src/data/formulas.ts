import type { FormulaDefinition } from '../types/edu';

export const FORMULAS: FormulaDefinition[] = [
  {
    id: 'newton-second-law',
    name: "Newton's Second Law of Motion",
    subject: 'physics',
    classLevel: '9',
    chapter: 'Chapter 3: Dynamics',
    equation: 'F = m × a',
    plainDescription:
      'The net force acting on a body equals the product of its mass and the acceleration produced in the direction of the force.',
    workedExample:
      'If a 5 kg block accelerates at 3 m/s², then F = 5 × 3 = 15 N.',
    calculatorType: 'newton-second',
    variables: [
      { symbol: 'm', name: 'Mass', unit: 'kg', defaultValue: 5, min: 0.01, step: 0.1 },
      { symbol: 'a', name: 'Acceleration', unit: 'm/s²', defaultValue: 3, step: 0.1 },
    ],
  },
  {
    id: 'ohms-law',
    name: "Ohm's Law",
    subject: 'physics',
    classLevel: '10',
    chapter: 'Chapter 14: Current Electricity',
    equation: 'V = I × R',
    plainDescription:
      'At constant temperature, the potential difference across a metallic conductor is directly proportional to the current flowing through it.',
    workedExample:
      'A 2 A current flowing through a 6 Ω resistor produces a voltage drop V = 2 × 6 = 12 V.',
    calculatorType: 'ohms-law',
    variables: [
      { symbol: 'I', name: 'Electric Current', unit: 'A', defaultValue: 2, min: 0, step: 0.1 },
      { symbol: 'R', name: 'Resistance', unit: 'Ω', defaultValue: 6, min: 0.1, step: 0.5 },
    ],
  },
  {
    id: 'average-speed',
    name: 'Average Speed',
    subject: 'physics',
    classLevel: '9',
    chapter: 'Chapter 2: Kinematics',
    equation: 'v = d / t',
    plainDescription:
      'Average speed is the total distance travelled by an object divided by the total time elapsed.',
    workedExample:
      'Covering 150 m in 10 s gives average speed v = 150 / 10 = 15 m/s.',
    calculatorType: 'average-speed',
    variables: [
      { symbol: 'd', name: 'Total Distance', unit: 'm', defaultValue: 150, min: 0, step: 1 },
      { symbol: 't', name: 'Time Elapsed', unit: 's', defaultValue: 10, min: 0.1, step: 0.5 },
    ],
  },
  {
    id: 'pythagoras-theorem',
    name: 'Pythagoras Theorem',
    subject: 'mathematics',
    classLevel: '9',
    chapter: 'Chapter 15: Pythagoras Theorem',
    equation: 'c = √(a² + b²)',
    plainDescription:
      'In a right-angled triangle, the square of the hypotenuse equals the sum of the squares of the base and perpendicular.',
    workedExample:
      'For perpendicular a = 3 cm and base b = 4 cm, hypotenuse c = √(9 + 16) = 5 cm.',
    calculatorType: 'pythagoras',
    variables: [
      { symbol: 'a', name: 'Perpendicular', unit: 'cm', defaultValue: 3, min: 0.1, step: 0.5 },
      { symbol: 'b', name: 'Base', unit: 'cm', defaultValue: 4, min: 0.1, step: 0.5 },
    ],
  },
  {
    id: 'area-of-triangle',
    name: 'Area of a Triangle',
    subject: 'mathematics',
    classLevel: '9',
    chapter: 'Geometry & Mensuration',
    equation: 'A = ½ × b × h',
    plainDescription:
      'The area of any triangle is half the product of its base length and perpendicular altitude.',
    workedExample:
      'For base b = 10 cm and height h = 6 cm, Area = 0.5 × 10 × 6 = 30 cm².',
    calculatorType: 'triangle-area',
    variables: [
      { symbol: 'b', name: 'Base', unit: 'cm', defaultValue: 10, min: 0.1, step: 0.5 },
      { symbol: 'h', name: 'Height', unit: 'cm', defaultValue: 6, min: 0.1, step: 0.5 },
    ],
  },
  {
    id: 'moles-calculation',
    name: 'Number of Moles',
    subject: 'chemistry',
    classLevel: '9',
    chapter: 'Chapter 1: Fundamentals of Chemistry',
    equation: 'n = m / M',
    plainDescription:
      'The number of moles of a substance equals its given mass in grams divided by its molar mass (g/mol).',
    workedExample:
      '36 g of water (M = 18 g/mol) equals n = 36 / 18 = 2.0 moles.',
    calculatorType: 'moles',
    variables: [
      { symbol: 'm', name: 'Given Mass', unit: 'g', defaultValue: 36, min: 0, step: 1 },
      { symbol: 'M', name: 'Molar Mass', unit: 'g/mol', defaultValue: 18, min: 1, step: 0.5 },
    ],
  },
  {
    id: 'photosynthesis-equation',
    name: 'Photosynthesis Balanced Equation',
    subject: 'biology',
    classLevel: '9',
    chapter: 'Chapter 7: Bioenergetics',
    equation: '6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂',
    plainDescription:
      'In the presence of sunlight and chlorophyll, 6 moles of carbon dioxide and 6 moles of water yield 1 mole of glucose and 6 moles of oxygen.',
    workedExample:
      'Using 12 moles of CO₂ (with excess water) yields 2 moles of glucose (360.32 g) and 12 moles of O₂.',
    calculatorType: 'photosynthesis',
    variables: [
      { symbol: 'CO2', name: 'Carbon Dioxide Input', unit: 'mol', defaultValue: 6, min: 0.1, step: 1 },
    ],
  },
  {
    id: 'aerobic-respiration-equation',
    name: 'Aerobic Respiration Balanced Equation',
    subject: 'biology',
    classLevel: '10',
    chapter: 'Chapter 1: Gaseous Exchange / Bioenergetics',
    equation: 'C₆H₁₂O₆ + 6O₂ → 6CO₂ + 6H₂O + 36–38 ATP',
    plainDescription:
      'Complete oxidation of 1 mole of glucose in mitochondria requires 6 moles of oxygen and releases 6 moles of CO₂, 6 moles of water, and up to 38 ATP.',
    workedExample:
      'Oxidizing 2 moles of glucose consumes 12 moles of O₂ and produces 12 moles of CO₂ and ~72–76 moles of ATP.',
    calculatorType: 'respiration',
    variables: [
      { symbol: 'C6H12O6', name: 'Glucose Oxidized', unit: 'mol', defaultValue: 1, min: 0.1, step: 0.5 },
    ],
  },
  {
    id: 'kinetic-energy',
    name: 'Kinetic Energy',
    subject: 'physics',
    classLevel: '9',
    chapter: 'Chapter 6: Work and Energy',
    equation: 'KE = ½ × m × v²',
    plainDescription:
      'Kinetic energy possessed by a moving object equals half the product of its mass and the square of its velocity.',
    workedExample:
      'A 4 kg mass moving at 5 m/s has KE = 0.5 × 4 × 25 = 50 J.',
    calculatorType: 'kinetic-energy',
    variables: [
      { symbol: 'm', name: 'Mass', unit: 'kg', defaultValue: 4, min: 0.1, step: 0.5 },
      { symbol: 'v', name: 'Velocity', unit: 'm/s', defaultValue: 5, min: 0, step: 0.5 },
    ],
  },
  {
    id: 'wave-speed',
    name: 'Wave Equation (Sound & Waves)',
    subject: 'physics',
    classLevel: '10',
    chapter: 'Chapter 10 & 11: Waves and Sound',
    equation: 'v = f × λ',
    plainDescription:
      'Wave speed equals the product of wave frequency (Hz) and wavelength (m).',
    workedExample:
      'A sound wave with frequency 440 Hz and wavelength 0.78 m travels at v = 440 × 0.78 = 343.2 m/s.',
    calculatorType: 'wave-speed',
    variables: [
      { symbol: 'f', name: 'Frequency', unit: 'Hz', defaultValue: 440, min: 1, step: 10 },
      { symbol: 'λ', name: 'Wavelength', unit: 'm', defaultValue: 0.78, min: 0.01, step: 0.02 },
    ],
  },
  {
    id: 'quadratic-formula',
    name: 'Quadratic Formula',
    subject: 'mathematics',
    classLevel: '10',
    chapter: 'Chapter 17: Quadratic Equations',
    equation: 'x = (-b ± √(b² - 4ac)) / (2a)',
    plainDescription:
      'Solves any standard quadratic equation ax² + bx + c = 0 (where a ≠ 0) and evaluates the discriminant Δ = b² - 4ac.',
    workedExample:
      'For x² - 5x + 6 = 0 (a=1, b=-5, c=6), Δ = 1 and roots are x = 3 and x = 2.',
    calculatorType: 'quadratic',
    variables: [
      { symbol: 'a', name: 'Coefficient a', unit: '', defaultValue: 1, step: 1 },
      { symbol: 'b', name: 'Coefficient b', unit: '', defaultValue: -5, step: 1 },
      { symbol: 'c', name: 'Constant c', unit: '', defaultValue: 6, step: 1 },
    ],
  },
  {
    id: 'density-formula',
    name: 'Density of a Substance',
    subject: 'physics',
    classLevel: '9',
    chapter: 'Chapter 1: Physical Quantities & Measurement',
    equation: 'ρ = m / V',
    plainDescription:
      'Density equals mass per unit volume of a substance. SI unit is kg/m³ (or g/cm³).',
    workedExample:
      'A 270 g block of volume 30 cm³ has density ρ = 270 / 30 = 9.0 g/cm³.',
    calculatorType: 'density',
    variables: [
      { symbol: 'm', name: 'Mass', unit: 'g', defaultValue: 270, min: 0.1, step: 10 },
      { symbol: 'V', name: 'Volume', unit: 'cm³', defaultValue: 30, min: 0.1, step: 5 },
    ],
  },
  {
    id: 'first-equation-motion',
    name: 'Equations of Motion (Velocity & Distance)',
    subject: 'physics',
    classLevel: '9',
    chapter: 'Chapter 2: Kinematics',
    equation: 'v = u + at  |  s = ut + ½at²',
    plainDescription:
      'Calculates final velocity and displacement for uniform acceleration a from initial velocity u over time t.',
    workedExample:
      'For u = 10 m/s, a = 4 m/s², t = 5 s: v = 10 + 4(5) = 30 m/s; s = 10(5) + 0.5(4)(25) = 100 m.',
    calculatorType: 'kinematics-velocity',
    variables: [
      { symbol: 'u', name: 'Initial Velocity', unit: 'm/s', defaultValue: 10, step: 1 },
      { symbol: 'a', name: 'Acceleration', unit: 'm/s²', defaultValue: 4, step: 0.5 },
      { symbol: 't', name: 'Time', unit: 's', defaultValue: 5, min: 0, step: 0.5 },
    ],
  },
];

export function evaluateFormula(
  calculatorType: FormulaDefinition['calculatorType'],
  values: Record<string, number>
): { primaryLabel: string; primaryValue: string; breakdown: string[] } {
  switch (calculatorType) {
    case 'newton-second': {
      const m = values.m ?? 0;
      const a = values.a ?? 0;
      const f = m * a;
      return {
        primaryLabel: 'Net Force (F)',
        primaryValue: `${Number(f.toFixed(4))} N`,
        breakdown: [`F = ${m} kg × ${a} m/s² = ${Number(f.toFixed(4))} N`],
      };
    }
    case 'ohms-law': {
      const i = values.I ?? 0;
      const r = values.R ?? 0;
      const v = i * r;
      const power = v * i;
      return {
        primaryLabel: 'Voltage (V)',
        primaryValue: `${Number(v.toFixed(4))} V`,
        breakdown: [
          `V = ${i} A × ${r} Ω = ${Number(v.toFixed(4))} V`,
          `Electrical Power P = V × I = ${Number(power.toFixed(4))} W`,
        ],
      };
    }
    case 'average-speed': {
      const d = values.d ?? 0;
      const t = values.t ?? 0;
      if (t <= 0) {
        return {
          primaryLabel: 'Average Speed (v)',
          primaryValue: 'Undefined (t must be > 0)',
          breakdown: ['Time elapsed must be greater than zero.'],
        };
      }
      const v = d / t;
      return {
        primaryLabel: 'Average Speed (v)',
        primaryValue: `${Number(v.toFixed(4))} m/s`,
        breakdown: [
          `v = ${d} m ÷ ${t} s = ${Number(v.toFixed(4))} m/s`,
          `Equivalent in km/h: ${Number((v * 3.6).toFixed(2))} km/h`,
        ],
      };
    }
    case 'pythagoras': {
      const a = values.a ?? 0;
      const b = values.b ?? 0;
      const c = Math.sqrt(a * a + b * b);
      return {
        primaryLabel: 'Hypotenuse (c)',
        primaryValue: `${Number(c.toFixed(4))} cm`,
        breakdown: [
          `c² = ${a}² + ${b}² = ${Number((a * a + b * b).toFixed(4))}`,
          `c = √${Number((a * a + b * b).toFixed(4))} = ${Number(c.toFixed(4))} cm`,
        ],
      };
    }
    case 'triangle-area': {
      const b = values.b ?? 0;
      const h = values.h ?? 0;
      const area = 0.5 * b * h;
      return {
        primaryLabel: 'Area (A)',
        primaryValue: `${Number(area.toFixed(4))} cm²`,
        breakdown: [`A = ½ × ${b} cm × ${h} cm = ${Number(area.toFixed(4))} cm²`],
      };
    }
    case 'moles': {
      const m = values.m ?? 0;
      const molar = values.M ?? 0;
      if (molar <= 0) {
        return {
          primaryLabel: 'Moles (n)',
          primaryValue: 'Undefined (M must be > 0)',
          breakdown: ['Molar mass must be greater than zero.'],
        };
      }
      const n = m / molar;
      const particles = n * 6.022e23;
      return {
        primaryLabel: 'Number of Moles (n)',
        primaryValue: `${Number(n.toFixed(4))} mol`,
        breakdown: [
          `n = ${m} g ÷ ${molar} g/mol = ${Number(n.toFixed(4))} mol`,
          `Particles (N = n × Nₐ): ${particles.toExponential(3)} molecules/atoms`,
        ],
      };
    }
    case 'photosynthesis': {
      const co2 = values.CO2 ?? 6;
      const glucoseMol = co2 / 6;
      const o2Mol = co2;
      const glucoseMass = glucoseMol * 180.16;
      return {
        primaryLabel: 'Glucose Produced',
        primaryValue: `${Number(glucoseMol.toFixed(3))} mol (${Number(glucoseMass.toFixed(2))} g)`,
        breakdown: [
          `H₂O required: ${Number(co2.toFixed(3))} mol`,
          `O₂ released: ${Number(o2Mol.toFixed(3))} mol`,
          `Molar mass of C₆H₁₂O₆ = 180.16 g/mol`,
        ],
      };
    }
    case 'respiration': {
      const glucose = values.C6H12O6 ?? 1;
      const o2 = glucose * 6;
      const co2 = glucose * 6;
      const atpLow = glucose * 36;
      const atpHigh = glucose * 38;
      return {
        primaryLabel: 'Energy Yield (ATP)',
        primaryValue: `${Number(atpLow.toFixed(1))}–${Number(atpHigh.toFixed(1))} mol ATP`,
        breakdown: [
          `O₂ consumed: ${Number(o2.toFixed(2))} mol`,
          `CO₂ & H₂O produced: ${Number(co2.toFixed(2))} mol each`,
        ],
      };
    }
    case 'kinetic-energy': {
      const m = values.m ?? 0;
      const v = values.v ?? 0;
      const ke = 0.5 * m * v * v;
      return {
        primaryLabel: 'Kinetic Energy (KE)',
        primaryValue: `${Number(ke.toFixed(4))} J`,
        breakdown: [`KE = 0.5 × ${m} kg × (${v} m/s)² = ${Number(ke.toFixed(4))} J`],
      };
    }
    case 'wave-speed': {
      const f = values.f ?? 0;
      const lam = values['λ'] ?? 0;
      const v = f * lam;
      const period = f > 0 ? 1 / f : 0;
      return {
        primaryLabel: 'Wave Speed (v)',
        primaryValue: `${Number(v.toFixed(4))} m/s`,
        breakdown: [
          `v = ${f} Hz × ${lam} m = ${Number(v.toFixed(4))} m/s`,
          `Time Period T = 1/f = ${period > 0 ? period.toExponential(3) : '—'} s`,
        ],
      };
    }
    case 'quadratic': {
      const a = values.a ?? 1;
      const b = values.b ?? 0;
      const c = values.c ?? 0;
      if (a === 0) {
        if (b === 0) {
          return {
            primaryLabel: 'Roots',
            primaryValue: 'Invalid (a = 0, b = 0)',
            breakdown: ['Provide non-zero coefficient a for a quadratic equation.'],
          };
        }
        const linearRoot = -c / b;
        return {
          primaryLabel: 'Linear Root (a = 0)',
          primaryValue: `x = ${Number(linearRoot.toFixed(4))}`,
          breakdown: ['When a = 0, equation reduces to bx + c = 0.'],
        };
      }
      const disc = b * b - 4 * a * c;
      if (disc > 0) {
        const r1 = (-b + Math.sqrt(disc)) / (2 * a);
        const r2 = (-b - Math.sqrt(disc)) / (2 * a);
        return {
          primaryLabel: 'Two Real Roots',
          primaryValue: `x₁ = ${Number(r1.toFixed(4))}, x₂ = ${Number(r2.toFixed(4))}`,
          breakdown: [`Discriminant Δ = b² - 4ac = ${Number(disc.toFixed(4))} (> 0, real & distinct)`],
        };
      }
      if (disc === 0) {
        const r = -b / (2 * a);
        return {
          primaryLabel: 'Equal Real Root',
          primaryValue: `x = ${Number(r.toFixed(4))}`,
          breakdown: [`Discriminant Δ = 0 (real & equal roots)`],
        };
      }
      const realPart = -b / (2 * a);
      const imagPart = Math.sqrt(Math.abs(disc)) / (2 * a);
      return {
        primaryLabel: 'Complex Conjugate Roots',
        primaryValue: `${Number(realPart.toFixed(3))} ± ${Number(imagPart.toFixed(3))}i`,
        breakdown: [`Discriminant Δ = ${Number(disc.toFixed(4))} (< 0, imaginary roots)`],
      };
    }
    case 'density': {
      const m = values.m ?? 0;
      const v = values.V ?? 0;
      if (v <= 0) {
        return {
          primaryLabel: 'Density (ρ)',
          primaryValue: 'Undefined (V must be > 0)',
          breakdown: ['Volume must be greater than zero.'],
        };
      }
      const rho = m / v;
      return {
        primaryLabel: 'Density (ρ)',
        primaryValue: `${Number(rho.toFixed(4))} g/cm³`,
        breakdown: [
          `ρ = ${m} g ÷ ${v} cm³ = ${Number(rho.toFixed(4))} g/cm³`,
          `In SI units: ${Number((rho * 1000).toFixed(2))} kg/m³`,
        ],
      };
    }
    case 'kinematics-velocity': {
      const u = values.u ?? 0;
      const a = values.a ?? 0;
      const t = values.t ?? 0;
      const v = u + a * t;
      const s = u * t + 0.5 * a * t * t;
      return {
        primaryLabel: 'Final Velocity (v)',
        primaryValue: `${Number(v.toFixed(4))} m/s`,
        breakdown: [
          `v = u + at = ${u} + (${a})(${t}) = ${Number(v.toFixed(4))} m/s`,
          `Displacement s = ut + ½at² = ${Number(s.toFixed(4))} m`,
        ],
      };
    }
  }
}
