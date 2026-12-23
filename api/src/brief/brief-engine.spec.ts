import {
  BriefItem,
  PriceBar,
  WatchlistInstrument,
  buildBrief,
  buildBriefItem,
  buildFactSentence,
  buildSectorSummary,
  compareBriefItems,
  evaluateFlags,
} from './brief-engine';

function bars(
  closes: number[],
  volumes?: number[],
  start = '2026-11-01',
): PriceBar[] {
  const startDate = new Date(`${start}T00:00:00Z`);
  return closes.map((close, index) => {
    const date = new Date(startDate);
    date.setUTCDate(startDate.getUTCDate() + index);
    return {
      tradeDate: date.toISOString().slice(0, 10),
      close,
      volume: volumes ? volumes[index] : 1000,
    };
  });
}

function stock(
  symbol: string,
  prices: PriceBar[],
  extras?: Partial<WatchlistInstrument>,
): WatchlistInstrument {
  return {
    symbol,
    name: extras?.name ?? `${symbol} Ltd`,
    sector: extras?.sector ?? 'Test',
    prices,
  };
}

describe('brief engine calculations', () => {
  const historyCloses = [
    100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 110, 111, 112, 113, 114,
    115, 116, 117, 118, 119, 120,
  ];
  const historyVolumes = Array.from({ length: 21 }, (_, i) => (i === 20 ? 3000 : 1000));
  const prices = bars(historyCloses, historyVolumes);
  const briefDate = prices[20].tradeDate;

  it('computes close, day change %, volume ratio, and 20-day high/low', () => {
    const item = buildBriefItem(stock('ALPHAENG', prices), briefDate);
    expect(item.status).toBe('ok');
    expect(item.close).toBe(120);
    expect(item.previousClose).toBe(119);
    expect(item.dayChangePct).toBeCloseTo(((120 - 119) / 119) * 100, 10);
    expect(item.avgVolume20d).toBe(1000);
    expect(item.volumeRatio).toBe(3);
    expect(item.high20d).toBe(119);
    expect(item.low20d).toBe(100);
  });

  it('uses only the previous 20 trading days, excluding the brief date', () => {
    const closes = [50, ...historyCloses];
    const volumes = [1000, ...historyVolumes];
    const extended = bars(closes, volumes);
    const item = buildBriefItem(stock('ALPHAENG', extended), extended[extended.length - 1].tradeDate);
    expect(item.low20d).toBe(100);
    expect(item.high20d).toBe(119);
    expect(item.close).toBe(120);
  });
});

describe('flag rules and boundaries', () => {
  it('flags a large move at exactly 5% and above, including negative moves', () => {
    expect(
      evaluateFlags({
        dayChangePct: 5,
        volumeRatio: 1,
        close: 100,
        high20d: 110,
        low20d: 90,
      }),
    ).toEqual([{ name: 'Large move', level: 'Critical' }]);

    expect(
      evaluateFlags({
        dayChangePct: -5,
        volumeRatio: 1,
        close: 100,
        high20d: 110,
        low20d: 90,
      }),
    ).toEqual([{ name: 'Large move', level: 'Critical' }]);
  });

  it('flags a notable move from 2% inclusive up to but not including 5%', () => {
    expect(
      evaluateFlags({
        dayChangePct: 2,
        volumeRatio: 1,
        close: 100,
        high20d: 110,
        low20d: 90,
      }),
    ).toEqual([{ name: 'Notable move', level: 'Caution' }]);

    expect(
      evaluateFlags({
        dayChangePct: -4.999,
        volumeRatio: 1,
        close: 100,
        high20d: 110,
        low20d: 90,
      }),
    ).toEqual([{ name: 'Notable move', level: 'Caution' }]);

    expect(
      evaluateFlags({
        dayChangePct: 1.999,
        volumeRatio: 1,
        close: 100,
        high20d: 110,
        low20d: 90,
      }),
    ).toEqual([]);
  });

  it('does not also emit notable move when the large-move threshold is met', () => {
    const flags = evaluateFlags({
      dayChangePct: 6.4,
      volumeRatio: 1,
      close: 100,
      high20d: 110,
      low20d: 90,
    });
    expect(flags.map((flag) => flag.name)).toEqual(['Large move']);
  });

  it('flags a volume spike at exactly 2.0x and not below', () => {
    expect(
      evaluateFlags({
        dayChangePct: 0,
        volumeRatio: 2.0,
        close: 100,
        high20d: 110,
        low20d: 90,
      }),
    ).toEqual([{ name: 'Volume spike', level: 'Caution' }]);

    expect(
      evaluateFlags({
        dayChangePct: 0,
        volumeRatio: 1.999,
        close: 100,
        high20d: 110,
        low20d: 90,
      }),
    ).toEqual([]);
  });

  it('flags a new 20-day high only when close is strictly above the prior high', () => {
    expect(
      evaluateFlags({
        dayChangePct: 0,
        volumeRatio: 1,
        close: 110.01,
        high20d: 110,
        low20d: 90,
      }),
    ).toEqual([{ name: 'New 20-day high', level: 'Info' }]);

    expect(
      evaluateFlags({
        dayChangePct: 0,
        volumeRatio: 1,
        close: 110,
        high20d: 110,
        low20d: 90,
      }),
    ).toEqual([]);
  });

  it('flags a new 20-day low only when close is strictly below the prior low', () => {
    expect(
      evaluateFlags({
        dayChangePct: 0,
        volumeRatio: 1,
        close: 89.99,
        high20d: 110,
        low20d: 90,
      }),
    ).toEqual([{ name: 'New 20-day low', level: 'Info' }]);

    expect(
      evaluateFlags({
        dayChangePct: 0,
        volumeRatio: 1,
        close: 90,
        high20d: 110,
        low20d: 90,
      }),
    ).toEqual([]);
  });

  it('can attach multiple flags to one stock', () => {
    const flags = evaluateFlags({
      dayChangePct: 3.2,
      volumeRatio: 2.6,
      close: 1412.71,
      high20d: 1385.55,
      low20d: 1274,
    });
    expect(flags).toEqual([
      { name: 'Notable move', level: 'Caution' },
      { name: 'Volume spike', level: 'Caution' },
      { name: 'New 20-day high', level: 'Info' },
    ]);
  });
});

describe('history and no-trade states', () => {
  it('marks 15 and 20 trading days as not enough history, and 21 as enough', () => {
    const fifteen = buildBriefItem(stock('HORIZONAUTO', bars(Array(15).fill(100))), bars(Array(15).fill(100))[14].tradeDate);
    const twentyPrices = bars(Array(20).fill(100));
    const twenty = buildBriefItem(stock('HORIZONAUTO', twentyPrices), twentyPrices[19].tradeDate);
    const twentyOnePrices = bars(Array.from({ length: 21 }, (_, i) => 100 + i));
    const twentyOne = buildBriefItem(
      stock('ALPHAENG', twentyOnePrices),
      twentyOnePrices[20].tradeDate,
    );

    expect(fifteen.status).toBe('not_enough_history');
    expect(fifteen.flags).toEqual([]);
    expect(twenty.status).toBe('not_enough_history');
    expect(twenty.flags).toEqual([]);
    expect(twentyOne.status).toBe('ok');
  });

  it('handles a stock that did not trade on the brief date', () => {
    const prices = bars(Array.from({ length: 21 }, (_, i) => 100 + i));
    const briefDate = '2026-12-01';
    const item = buildBriefItem(stock('GANGAPHARMA', prices), briefDate);
    expect(item.status).toBe('no_trade');
    expect(item.flags).toEqual([]);
    expect(item.sentence).toContain('did not trade');
  });
});

describe('card ordering', () => {
  function item(partial: Partial<BriefItem> & Pick<BriefItem, 'symbol'>): BriefItem {
    return {
      name: partial.symbol,
      sector: 'Test',
      status: 'ok',
      close: 100,
      previousClose: 100,
      dayChangePct: 0,
      volume: 1000,
      avgVolume20d: 1000,
      volumeRatio: 1,
      high20d: 100,
      low20d: 100,
      flags: [],
      highestFlagLevel: 'None',
      sentence: '',
      ...partial,
    };
  }

  it('orders by flag level, then absolute day change, then symbol', () => {
    const items = [
      item({ symbol: 'ZZZ', highestFlagLevel: 'None', dayChangePct: 9 }),
      item({ symbol: 'BBB', highestFlagLevel: 'Caution', dayChangePct: -2.5 }),
      item({ symbol: 'AAA', highestFlagLevel: 'Critical', dayChangePct: -6 }),
      item({ symbol: 'CCC', highestFlagLevel: 'Caution', dayChangePct: 3.1 }),
      item({ symbol: 'DDD', highestFlagLevel: 'Info', dayChangePct: 1 }),
      item({ symbol: 'EEE', highestFlagLevel: 'Caution', dayChangePct: 3.1 }),
      item({
        symbol: 'HORIZONAUTO',
        status: 'not_enough_history',
        dayChangePct: null,
        highestFlagLevel: 'None',
      }),
    ].sort(compareBriefItems);

    expect(items.map((row) => row.symbol)).toEqual([
      'AAA',
      'CCC',
      'EEE',
      'BBB',
      'DDD',
      'ZZZ',
      'HORIZONAUTO',
    ]);
  });

  it('places not-enough-history cards after normal cards', () => {
    const prices = bars(Array.from({ length: 21 }, (_, i) => 100 + i * 0.1));
    const briefDate = prices[20].tradeDate;
    const result = buildBrief(
      [
        stock('HORIZONAUTO', bars(Array(10).fill(50))),
        stock('ALPHAENG', prices),
      ],
      briefDate,
    );
    expect(result[0].symbol).toBe('ALPHAENG');
    expect(result[1].symbol).toBe('HORIZONAUTO');
    expect(result[1].status).toBe('not_enough_history');
  });
});

describe('fact-only sentence template', () => {
  it('formats an upward move with rupee price and volume ratio', () => {
    expect(
      buildFactSentence({
        symbol: 'ALPHAENG',
        status: 'ok',
        close: 1412.71,
        dayChangePct: 3.1996,
        volumeRatio: 2.6422,
        briefDate: '2026-12-17',
      }),
    ).toBe(
      'ALPHAENG closed at ₹1,412.71, up 3.20%, on 2.6 times its 20-day average volume.',
    );
  });

  it('formats a downward move', () => {
    expect(
      buildFactSentence({
        symbol: 'DELTAPOWER',
        status: 'ok',
        close: 337.43,
        dayChangePct: -6.402,
        volumeRatio: 3.0587,
        briefDate: '2026-12-17',
      }),
    ).toBe(
      'DELTAPOWER closed at ₹337.43, down 6.40%, on 3.1 times its 20-day average volume.',
    );
  });

  it('formats an unchanged move', () => {
    expect(
      buildFactSentence({
        symbol: 'CORALBANK',
        status: 'ok',
        close: 771.4,
        dayChangePct: 0,
        volumeRatio: 0.9168,
        briefDate: '2026-12-17',
      }),
    ).toBe(
      'CORALBANK closed at ₹771.40, unchanged at 0.00%, on 0.9 times its 20-day average volume.',
    );
  });
});

describe('sector summary', () => {
  it('counts up, down, and unchanged names per sector', () => {
    const summary = buildSectorSummary([
      {
        symbol: 'A',
        name: 'A',
        sector: 'Power',
        status: 'ok',
        close: 1,
        previousClose: 1,
        dayChangePct: 1.2,
        volume: 1,
        avgVolume20d: 1,
        volumeRatio: 1,
        high20d: 1,
        low20d: 1,
        flags: [],
        highestFlagLevel: 'None',
        sentence: '',
      },
      {
        symbol: 'B',
        name: 'B',
        sector: 'Power',
        status: 'ok',
        close: 1,
        previousClose: 1,
        dayChangePct: -0.4,
        volume: 1,
        avgVolume20d: 1,
        volumeRatio: 1,
        high20d: 1,
        low20d: 1,
        flags: [],
        highestFlagLevel: 'None',
        sentence: '',
      },
      {
        symbol: 'C',
        name: 'C',
        sector: 'Power',
        status: 'not_enough_history',
        close: null,
        previousClose: null,
        dayChangePct: null,
        volume: null,
        avgVolume20d: null,
        volumeRatio: null,
        high20d: null,
        low20d: null,
        flags: [],
        highestFlagLevel: 'None',
        sentence: '',
      },
    ]);
    expect(summary).toEqual([{ sector: 'Power', up: 1, down: 1, unchanged: 0 }]);
  });
});
