import { describe, it, expect } from 'vitest';
import { buildCompanyCatalysts, cleanNewsText, marketDay, scoreCompanyCatalyst } from './companyCatalysts';

const NOW = Date.UTC(2026, 11, 10, 15, 0, 0); // 2026-12-10 15:00 UTC
const TODAY = Math.floor(NOW / 1000);

describe('buildCompanyCatalysts', () => {
  it('clasifica un filing 10-Q como SEC/Filing', () => {
    const [c] = buildCompanyCatalysts(
      [
        {
          headline: 'Nvidia filed the delayed 10-Q Wednesday, 49 minutes before the deadline',
          summary: 'The chipmaker beat the filing deadline.',
          source: 'Sherwood',
          url: 'https://example.com/nvda-10q',
          datetime: TODAY,
        },
      ],
      'NVDA',
      { now: NOW },
    );
    expect(c.category).toBe('filings');
    expect(c.categoryLabel).toBe('SEC / Filing');
    expect(c.emoji).toBe('📄');
    expect(c.importance).toBeGreaterThanOrEqual(75);
    expect(c.impact).toBe('alto');
    expect(c.title).toContain('10-Q');
  });

  it('clasifica una sesión del Congreso como Legal/Regulatorio', () => {
    const [c] = buildCompanyCatalysts(
      [{ headline: 'Jensen Huang faces a classified House Intelligence session', datetime: TODAY }],
      'NVDA',
      { now: NOW },
    );
    expect(c.category).toBe('legal');
    expect(c.emoji).toBe('⚖️');
    expect(c.importance).toBeGreaterThanOrEqual(60);
  });

  it('detecta resultados, analistas y corporativo', () => {
    const rows = buildCompanyCatalysts(
      [
        { headline: 'Acme beats estimates as revenue jumps 20%', datetime: TODAY },
        { headline: 'Analyst upgrade: Morgan Stanley raises price target', datetime: TODAY - 3600 },
        { headline: 'Acme wins a $2 billion contract with the Defense Department', datetime: TODAY - 7200 },
      ],
      'ACME',
      { now: NOW },
    );
    const byTitle = Object.fromEntries(rows.map((r) => [r.title, r]));
    expect(byTitle['Acme beats estimates as revenue jumps 20%'].category).toBe('earnings');
    expect(byTitle['Analyst upgrade: Morgan Stanley raises price target'].category).toBe('analyst');
    expect(byTitle['Acme wins a $2 billion contract with the Defense Department'].category).toBe('corporate');
  });

  it('ordena por importancia y luego por fecha, y aplica el límite', () => {
    const rows = buildCompanyCatalysts(
      [
        { headline: 'Old news A', datetime: TODAY - 3 * 86400 },
        { headline: 'Newest news C', datetime: TODAY },
        { headline: 'Middle news B', datetime: TODAY - 86400 },
      ],
      'NVDA',
      { now: NOW, limit: 2 },
    );
    expect(rows).toHaveLength(2);
    expect(rows[0].title).toBe('Newest news C');
    expect(rows[1].title).toBe('Middle news B');
  });

  it('deduplica titulares equivalentes', () => {
    const rows = buildCompanyCatalysts(
      [
        { headline: 'Nvidia files delayed 10-Q!', url: 'a', datetime: TODAY },
        { headline: 'nvidia files delayed 10-Q', url: 'b', datetime: TODAY - 60 },
      ],
      'NVDA',
      { now: NOW },
    );
    expect(rows).toHaveLength(1);
  });

  it('ignora titulares vacíos y devuelve [] sin noticias', () => {
    expect(buildCompanyCatalysts([], 'NVDA', { now: NOW })).toEqual([]);
    expect(buildCompanyCatalysts([{ headline: '   ' }], 'NVDA', { now: NOW })).toEqual([]);
    expect(buildCompanyCatalysts(null, 'NVDA', { now: NOW })).toEqual([]);
  });

  it('una acción major recibe más importancia que una desconocida', () => {
    const headline = 'Company wins a contract worth $1 billion';
    const major = scoreCompanyCatalyst(headline, { time: NOW, now: NOW, symbol: 'NVDA' });
    const small = scoreCompanyCatalyst(headline, { time: NOW, now: NOW, symbol: 'ZZZZ' });
    expect(major.importance).toBeGreaterThan(small.importance);
  });

  it('prioriza el titular sobre el resumen al clasificar', () => {
    const [c] = buildCompanyCatalysts(
      [
        {
          headline: 'Why Broadcom Stock Popped Again Today',
          summary: 'Wall Street told us Broadcom was still doing fine last month.',
          datetime: TODAY,
        },
      ],
      'AVGO',
      { now: NOW },
    );
    expect(c.category).toBe('other');
    expect(c.categoryLabel).toBe('Noticia');
  });

  it('diversifica categorías para que un solo evento no acapare la lista', () => {
    const legal = [
      'What lawmakers may ask Jensen Huang at his classified hearing',
      'Jensen Huang House Intelligence hearing: the security clearance question',
      'Huang appearance before Congress: what to expect',
      'Marco Rubio confident on national security amid Nvidia hearing',
      'Jensen Huang faces Congress in classified session',
    ].map((headline, i) => ({ headline, datetime: TODAY - i * 60 }));
    const rows = buildCompanyCatalysts(
      [
        ...legal,
        { headline: 'Nvidia files delayed 10-Q SEC filing', datetime: TODAY - 3600 },
        { headline: 'Nvidia beats estimates as revenue jumps', datetime: TODAY - 7200 },
      ],
      'NVDA',
      { now: NOW, limit: 5 },
    );
    const cats = rows.map((r) => r.category);
    expect(cats.filter((c) => c === 'legal').length).toBeLessThanOrEqual(3);
    expect(cats).toContain('filings');
    expect(cats).toContain('earnings');
  });

  it('propaga el sentiment de la noticia', () => {
    const [c] = buildCompanyCatalysts(
      [{ headline: 'Acme raises guidance', datetime: TODAY, sentiment: 'positive' }],
      'ACME',
      { now: NOW },
    );
    expect(c.sentiment).toBe('positive');
  });

  it('fecha las noticias de la tarde ET en el día ET, no en el día UTC siguiente', () => {
    const eveningEt = Date.UTC(2026, 11, 11, 0, 30, 0); // 19:30 ET del 10-dic
    expect(marketDay(eveningEt)).toBe('2026-12-10');
    const [c] = buildCompanyCatalysts(
      [{ headline: 'Nvidia CEO Huang testifies before House Intelligence Committee', datetime: Math.floor(eveningEt / 1000) }],
      'NVDA',
      { now: eveningEt },
    );
    expect(c.date).toBe('2026-12-10');
  });
});

describe('cleanNewsText', () => {
  it('quita HTML y decodifica entidades', () => {
    expect(cleanNewsText('<p>Hello &amp; <b>world</b></p>')).toBe('Hello & world');
  });

  it('trunca con elipsis', () => {
    const out = cleanNewsText('a'.repeat(20), 10);
    expect(out).toHaveLength(10);
    expect(out.endsWith('…')).toBe(true);
  });
});
