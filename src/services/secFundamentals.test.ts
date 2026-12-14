import { describe, expect, it } from 'vitest';
import { extractSecFundamentals } from './secFundamentals';

function fact(start: string, end: string, val: number, filed: string, fy: number, fp: string) {
  return { start, end, val, filed, fy, fp, form: fp === 'FY' ? '10-K' : '10-Q' };
}

function rawFacts(options: {
  revenue?: Array<{ start: string; end: string; val: number; filed: string; fy: number; fp: string }>;
  eps?: Array<{ start: string; end: string; val: number; filed: string; fy: number; fp: string }>;
}) {
  return {
    entityName: 'Test Corp',
    facts: {
      'us-gaap': {
        Revenues: { units: { USD: options.revenue ?? [] } },
        EarningsPerShareDiluted: { units: { 'USD/shares': options.eps ?? [] } },
        WeightedAverageNumberOfDilutedSharesOutstanding: {
          units: {
            shares: (options.revenue ?? []).map((row) => ({ ...row, val: 100 })),
          },
        },
      },
    },
  };
}

const quarters2024 = [
  fact('2024-01-01', '2024-03-31', 100, '2024-05-01', 2024, 'Q1'),
  fact('2024-04-01', '2024-06-30', 110, '2024-08-01', 2024, 'Q2'),
  fact('2024-07-01', '2024-09-30', 120, '2024-11-01', 2024, 'Q3'),
  fact('2024-01-01', '2024-12-31', 450, '2025-02-01', 2024, 'FY'),
  fact('2025-01-01', '2025-03-31', 150, '2025-05-01', 2025, 'Q1'),
];

const eps2024 = [
  fact('2024-01-01', '2024-03-31', 5, '2024-05-01', 2024, 'Q1'),
  fact('2024-04-01', '2024-06-30', 5, '2024-08-01', 2024, 'Q2'),
  fact('2024-07-01', '2024-09-30', 5, '2024-11-01', 2024, 'Q3'),
  fact('2024-01-01', '2024-12-31', 24, '2025-02-01', 2024, 'FY'),
  fact('2025-01-01', '2025-03-31', 6, '2025-05-01', 2025, 'Q1'),
];

const preSplitEps2024 = [
  fact('2024-01-01', '2024-03-31', 10, '2024-05-01', 2024, 'Q1'),
  fact('2024-04-01', '2024-06-30', 5, '2024-08-01', 2024, 'Q2'),
  fact('2024-07-01', '2024-09-30', 5, '2024-11-01', 2024, 'Q3'),
  fact('2024-01-01', '2024-12-31', 24, '2025-02-01', 2024, 'FY'),
  fact('2025-01-01', '2025-03-31', 6, '2025-05-01', 2025, 'Q1'),
];

describe('extractSecFundamentals', () => {
  it('deriva el Q4 desde el anual y etiqueta el año/trimestre fiscal', () => {
    const out = extractSecFundamentals(rawFacts({ revenue: quarters2024, eps: eps2024 }), '0000000001', '12-31');
    expect(out).not.toBeNull();
    expect(out?.quarters).toHaveLength(5);

    const q4 = out?.quarters.find((row) => row.date === '2024-12-31');
    expect(q4?.revenue).toBe(120);
    expect(q4?.eps).toBe(9);
    expect(q4?.fiscalYear).toBe(2024);
    expect(q4?.fiscalQuarter).toBe(4);

    const q1 = out?.quarters.find((row) => row.date === '2025-03-31');
    expect(q1?.fiscalYear).toBe(2025);
    expect(q1?.fiscalQuarter).toBe(1);
    expect(out?.annual).toHaveLength(1);
  });

  it('ajusta el EPS por el split posterior a la fecha de presentacion', () => {
    const out = extractSecFundamentals(
      rawFacts({ revenue: quarters2024, eps: preSplitEps2024 }),
      '0000000001',
      '12-31',
      [{ date: '2024-06-01', numerator: 2, denominator: 1 }]
    );

    expect(out?.quarters.find((row) => row.date === '2024-03-31')?.eps).toBe(5);
    expect(out?.quarters.find((row) => row.date === '2024-06-30')?.eps).toBe(5);
    expect(out?.quarters.find((row) => row.date === '2024-09-30')?.eps).toBe(5);
    expect(out?.quarters.find((row) => row.date === '2024-12-31')?.eps).toBe(9);
  });

  it('usa el año fiscal de enero para ordenar Q4/Q1 aunque el fin de semana caiga un dia antes', () => {
    const revenue = [
      fact('2024-01-29', '2024-04-28', 100, '2024-05-29', 2025, 'Q1'),
      fact('2024-04-29', '2024-07-28', 110, '2024-08-28', 2025, 'Q2'),
      fact('2024-07-29', '2024-10-27', 120, '2024-11-20', 2025, 'Q3'),
      fact('2024-01-29', '2025-01-26', 520, '2025-02-26', 2025, 'FY'),
      fact('2025-01-27', '2025-04-27', 150, '2025-05-28', 2026, 'Q1'),
      fact('2025-04-28', '2025-07-27', 160, '2025-08-27', 2026, 'Q2'),
      fact('2025-07-28', '2025-10-26', 170, '2025-11-19', 2026, 'Q3'),
      fact('2025-01-27', '2026-01-25', 800, '2026-02-25', 2026, 'FY'),
    ];

    const out = extractSecFundamentals(rawFacts({ revenue }), '0000000001', '01-25');
    const q4 = out?.quarters.find((row) => row.date === '2025-01-26');
    const q1 = out?.quarters.find((row) => row.date === '2025-04-27');
    const q3 = out?.quarters.find((row) => row.date === '2025-10-26');
    const q4Next = out?.quarters.find((row) => row.date === '2026-01-25');

    expect(q4?.fiscalYear).toBe(2025);
    expect(q4?.fiscalQuarter).toBe(4);
    expect(q4?.revenue).toBe(190);
    expect(q1?.fiscalYear).toBe(2026);
    expect(q1?.fiscalQuarter).toBe(1);
    expect(q3?.fiscalYear).toBe(2026);
    expect(q3?.fiscalQuarter).toBe(3);
    expect(q4Next?.fiscalYear).toBe(2026);
    expect(q4Next?.fiscalQuarter).toBe(4);
    expect(q4Next?.revenue).toBe(320);
  });

  it('devuelve null cuando no hay ingresos ni EPS', () => {
    expect(extractSecFundamentals(rawFacts({}), '', '12-31')).toBeNull();
  });
});
