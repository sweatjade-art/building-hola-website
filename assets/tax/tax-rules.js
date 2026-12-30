/* 세금 계산기의 세율·공제·구간. 세법이 바뀌면 이 파일의 숫자만 고칩니다.
 * 단위: 금액은 원, 세율은 소수(0.04 = 4%), 구간 [여기까지, 세율] (Infinity = 그 위 전부)
 * law = 근거 조문, from = 적용 시작, checked = 원문을 확인한 날, watch = 바뀔 수 있어 다시 볼 것
 * 고친 뒤에는 asOf·asOfLabel을 바꾸고  node tests/tax.test.js  로 확인합니다. */
(function (root) {
  const E = 1e8, M = 1e4, UP = Infinity;
  root.TAX_RULES = {
    asOf: '2027-01-01',
    asOfLabel: '2027년 1월 기준',

    // ── 취득세 ──
    acquisition: {
      law: '지방세법 제11조·제13조·제13조의2·제15조', from: '2026-07-01 시행본', checked: '2026-12-30',
      watch: '지방세법 개정안이 국회에 남아 있음(2026-12-30). 감면은 지방세특례제한법이라 넣지 않음',
      buy: 0.04, buyFarm: 0.03, gift: 0.035, build: 0.028, inherit: 0.028, inheritFarm: 0.023,
      inheritNoHome: 0.008,      // 제15조 제1항 제2호: 2.8% - 2%
      remodel: 0.02,             // 제15조 제2항 제1호: 면적이 늘지 않는 개수
      base: 0.02,                // 중과기준세율
      house: { low: 6 * E, high: 9 * E, lowRate: 0.01, highRate: 0.03 },
      houseHeavy8: 0.08, houseHeavy12: 0.12
    },
    acquisitionExtra: {
      law: '지방세법 제151조, 농어촌특별세법 제4조·제5조', from: '2026-05-12 시행본', checked: '2026-12-30',
      edu: 0.2, rural: 0.1
    },

    // ── 양도소득세 ──
    transfer: {
      law: '소득세법 제55조·제95조·제103조·제104조(법률 제22151호)', from: '2027-01-01 양도분', checked: '2026-12-30',
      watch: '2028-01-01부터 장기보유 공제가 거주 중심으로 바뀌고, 비사업용 토지는 +20%p에 공제 제외',
      brackets: [[1400 * M, 0.06], [5000 * M, 0.15], [8800 * M, 0.24], [1.5 * E, 0.35], [3 * E, 0.38], [5 * E, 0.40], [10 * E, 0.42], [UP, 0.45]],
      basic: 250 * M,
      longHome: { deduction: 2500 * M, liveYears: 10, maxPrice: 30 * E },
      nonBizAdd: 0.10,
      short: { under1: 0.5, under2: 0.4, homeUnder1: 0.7, homeUnder2: 0.6 },
      homeExempt: 12 * E,
      hold: { from: 3, perYear: 0.02, max: 0.30 },
      homeHold: { from: 3, perYear: 0.04, max: 0.40 },
      homeLive: { from: 2, perYear: 0.04, max: 0.40 },
      localRate: 0.1             // 지방세법 제103조의3: 국세 세율의 10분의 1
    },

    // ── 재산세 ──
    property: {
      law: '지방세법 제110조~제112조·제146조·제151조, 시행령 제109조·제138조', from: '2026-12-03 시행본', checked: '2026-12-30',
      watch: '1주택 공정시장가액비율(2026년 43~45%)과 공시가격 9억 원 이하 1주택 특례세율은 2027년분이 정해지지 않음',
      ratio: 0.7, houseRatio: 0.6,
      building: 0.0025, factoryInHousingZone: 0.005,
      landSeparate: [[2 * E, 0.002], [10 * E, 0.003], [UP, 0.004]],
      landGeneral: [[5000 * M, 0.002], [1 * E, 0.003], [UP, 0.005]],
      landFactory: 0.002,
      house: [[6000 * M, 0.001], [1.5 * E, 0.0015], [3 * E, 0.0025], [UP, 0.004]],
      city: 0.0014, edu: 0.2,
      fire: [[600 * M, 0.0004], [1300 * M, 0.0005], [2600 * M, 0.0006], [3900 * M, 0.0008], [6400 * M, 0.001], [UP, 0.0012]]
    },

    // ── 종합부동산세 ──
    comprehensive: {
      law: '종합부동산세법 제7조~제14조(법률 제22153호), 시행령 제2조의4', from: '2027년분', checked: '2026-12-30',
      watch: '주택 공정시장가액비율은 법이 정한 최저 70%로 넣음. 2027년 시행령이 나오면 houseRatio 확인. 빈 땅 45억 원 초과 구간은 2028년부터 4%',
      landRatio: 1.0, houseRatio: 0.7,
      separate: { deduction: 80 * E, brackets: [[200 * E, 0.005], [400 * E, 0.006], [UP, 0.007]], topPropertyRate: 0.004 },
      general: { deduction: 5 * E, brackets: [[15 * E, 0.01], [45 * E, 0.02], [UP, 0.03]], topPropertyRate: 0.005 },
      house: {
        threshold: { oneHome: 14 * E, other: 9 * E },
        deduction: { live: 14 * E, away: 12 * E, coupleLive: 9 * E, coupleAway: 6 * E, otherBase: 4 * E, otherLive: 5 * E },
        upTo2: [[3 * E, 0.005], [6 * E, 0.007], [12 * E, 0.013], [25 * E, 0.015], [50 * E, 0.02], [94 * E, 0.027], [UP, 0.035]],
        from3: [[3 * E, 0.005], [6 * E, 0.007], [12 * E, 0.013], [25 * E, 0.02], [50 * E, 0.03], [94 * E, 0.04], [UP, 0.05]],
        corp2: 0.035, corp3: 0.05, topPropertyRate: 0.004,
        age: [[70, 0.4], [65, 0.3], [60, 0.2]],
        live: [[15, 0.5], [10, 0.4], [5, 0.2]],
        hold: [[15, 0.25], [10, 0.2], [5, 0.1]],
        creditRate: 0.8, creditMax: 800 * M
      },
      rural: 0.2
    },

    // ── 상속세·증여세 ──
    gift: {
      law: '상속세 및 증여세법 제26조·제47조·제53조~제58조·제69조', from: '2027-01-01 시행본', checked: '2026-12-30',
      brackets: [[1 * E, 0.1], [5 * E, 0.2], [10 * E, 0.3], [30 * E, 0.4], [UP, 0.5]],
      deduction: { spouse: 6 * E, adultChild: 5000 * M, minorChild: 2000 * M, parent: 5000 * M, relative: 1000 * M, other: 0 },
      marriageBirth: 1 * E,
      skip: 0.3, skipMinor: 0.4, skipMinorOver: 20 * E,
      reportCredit: 0.03, minBase: 50 * M
    },
    inheritance: {
      law: '상속세 및 증여세법 제18조~제26조·제69조', from: '2027-01-01 시행본', checked: '2026-12-30',
      basic: 2 * E, perChild: 5000 * M, lump: 5 * E,
      spouseMin: 5 * E, spouseMax: 30 * E,
      financial: { small: 2000 * M, rate: 0.2, max: 2 * E }
    },

    // ── 건물 부가가치세·근저당 등기 ──
    vat: { law: '부가가치세법 제29조·제30조, 시행령 제64조', from: '2027-01-01 시행본', checked: '2026-12-30', rate: 0.1 },
    mortgage: { law: '지방세법 제28조·제151조', from: '2026-07-01 시행본', checked: '2026-12-30', rate: 0.002, min: 6000, edu: 0.2 }
  };
})(typeof window !== 'undefined' ? window : globalThis);
