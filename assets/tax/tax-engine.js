/* 세금 계산식. 숫자(세율·공제)는 여기 쓰지 않고 tax-rules.js에서 읽습니다. 금액은 모두 원 단위입니다. */
(function (root) {
  const R = root.TAX_RULES;
  const cut = (v) => Math.max(0, Math.floor((v + 0.01) / 10) * 10); // 10원 미만 버림
  const sum = (a) => a.reduce((x, y) => x + y, 0);

  function progressive(base, brackets, add = 0) {
    let tax = 0, prev = 0;
    for (const [upTo, rate] of brackets) {
      if (base <= prev) break;
      tax += (Math.min(base, upTo) - prev) * (rate + add);
      prev = upTo;
    }
    return tax;
  }
  const tier = (years, table) => { const t = table.find(([from]) => years >= from); return t ? t[1] : 0; };
  const byYear = (years, t) => (years < t.from ? 0 : Math.min(t.max, Math.floor(years) * t.perYear));
  /* 사람별 결과를 줄마다 더해 하나의 표로 만듭니다. */
  function merge(people, shares) {
    const rows = people[0].map((r, i) => ({ label: r[0], amount: sum(people.map((p) => p[i][1])) }));
    const each = people.map((p) => sum(p.map((r) => r[1])));
    return { rows, total: sum(each), each, shares };
  }

  // ── 취득세 ── kind: buy, buyFarm, buyHouse, gift, giftHouse, inherit, inheritFarm, inheritNoHome, build, remodel
  function acquisitionRates({ kind, price, corp = 'none', houseTax = 'normal', small = false, giftHeavy = false }) {
    const A = R.acquisition, X = R.acquisitionExtra;
    let main, edu, rural = A.base * X.rural;
    if (kind === 'buyHouse') {
      if (houseTax === 'normal') {
        const h = A.house;
        main = price <= h.low ? h.lowRate : price > h.high ? h.highRate
          : Math.round((price * 2 / (3 * 1e8) - 3) * 100 + 1e-6) / 1e4;
        edu = main * 0.5 * X.edu;
      } else {
        main = houseTax === 'heavy8' ? A.houseHeavy8 : A.houseHeavy12;
        edu = (A.buy - A.base) * X.edu;
        rural = (A.base + main - A.buy) * X.rural;
      }
    } else if (kind === 'giftHouse' && giftHeavy) {
      main = A.houseHeavy12; edu = (A.buy - A.base) * X.edu; rural = (A.base + main - A.buy) * X.rural;
    } else if (kind === 'inheritNoHome') {
      main = A.inheritNoHome; edu = (A.inherit - A.base) * X.edu; rural = 0;
    } else if (kind === 'remodel') {
      main = A.remodel; edu = 0; rural = A.remodel * X.rural;
    } else {
      const s = { buy: A.buy, buyFarm: A.buyFarm, gift: A.gift, giftHouse: A.gift, inherit: A.inherit, inheritFarm: A.inheritFarm, build: A.build }[kind];
      main = s; edu = (s - A.base) * X.edu;
      if (kind === 'buy' || kind === 'build') {
        if (corp === 'city') { main = s * 3 - A.base * 2; edu *= 3; }
        if (corp === 'hq') { main = s + A.base * 2; rural = A.base * 3 * X.rural; }
        if (corp === 'both') { main = s * 3; edu *= 3; rural = A.base * 3 * X.rural; }
      }
    }
    if (small && ['buyHouse', 'giftHouse', 'inherit', 'build'].includes(kind)) rural = 0;
    return { main, edu, rural };
  }
  function acquisition(input) {
    const shares = input.shares || [1], r = acquisitionRates(input);
    const people = shares.map((s) => [['취득세', cut(input.price * s * r.main)], ['지방교육세', cut(input.price * s * r.edu)], ['농어촌특별세', cut(input.price * s * r.rural)]]);
    return { ...merge(people, shares), rates: r, rate: r.main + r.edu + r.rural };
  }

  // ── 양도소득세 ── kind: building, nonBiz, home1(1세대 1주택 비과세 요건을 갖춘 집), home
  function transfer({ kind, price, cost, expense = 0, holdYears, liveYears = 0, shares = [1] }) {
    const T = R.transfer, gain = Math.max(0, price - cost - expense);
    const isHome = kind === 'home1' || kind === 'home';
    let taxableGain = gain, rate = byYear(holdYears, T.hold);
    if (kind === 'home1') {
      taxableGain = price <= T.homeExempt ? 0 : gain * (price - T.homeExempt) / price;
      if (liveYears >= 2 && holdYears >= T.homeHold.from) rate = byYear(holdYears, T.homeHold) + byYear(liveYears, T.homeLive);
    }
    const longDeduction = taxableGain * rate, income = taxableGain - longDeduction;
    const longHome = kind === 'home1' && shares.length === 1 && liveYears >= T.longHome.liveYears && price <= T.longHome.maxPrice;
    const basic = longHome ? T.longHome.deduction : T.basic;
    const calc = (base) => {
      const list = [progressive(base, T.brackets, kind === 'nonBiz' ? T.nonBizAdd : 0)];
      if (holdYears < 1) list.push(base * (isHome ? T.short.homeUnder1 : T.short.under1));
      else if (holdYears < 2) list.push(base * (isHome ? T.short.homeUnder2 : T.short.under2));
      return Math.max(...list);
    };
    const bases = shares.map((s) => Math.max(0, income * s - basic));
    const people = bases.map((b) => { const t = calc(b); return [['양도소득세', cut(t)], ['지방소득세', cut(t * T.localRate)]]; });
    return { ...merge(people, shares), gain, loss: price - cost - expense < 0, taxableGain, longRate: rate, longDeduction, income, basic, longHome, base: sum(bases), exempt: kind === 'home1' && taxableGain === 0 && gain > 0 };
  }

  // ── 재산세 ── use: building, factoryGeneral, factoryZone, land, house
  const landRules = { separate: 'landSeparate', general: 'landGeneral' };
  function property({ use, building = 0, factoryRate = false, land = 0, landType = 'separate', house = 0, fire = 1, city = true, shares = [1] }) {
    const P = R.property, isHouse = use === 'house';
    const bBase = building * P.ratio, hBase = house * P.houseRatio;
    const people = shares.map((s) => {
      if (isHouse) {
        const main = progressive(hBase, P.house) * s;
        return [['재산세', cut(main)], ['도시지역분', cut(city ? hBase * s * P.city : 0)], ['지방교육세', cut(main * P.edu)]];
      }
      const lBase = land * s * P.ratio;
      const lTax = landType === 'factory' ? lBase * P.landFactory : progressive(lBase, P[landRules[landType]]);
      const bTax = bBase * s * (factoryRate ? P.factoryInHousingZone : P.building);
      return [['건물 재산세', cut(bTax)], ['토지 재산세', cut(lTax)], ['도시지역분', cut(city ? (bBase * s + lBase) * P.city : 0)],
        ['지방교육세', cut((bTax + lTax) * P.edu)], ['지역자원시설세', cut(progressive(bBase, P.fire) * fire * s)]];
    });
    return merge(people, shares);
  }

  // ── 종합부동산세 ──
  function landCts({ type, value, shares = [1] }) {
    const C = R.comprehensive, c = C[type], P = R.property;
    const people = shares.map((s) => {
      const v = value * s, base = Math.max(0, v - c.deduction) * C.landRatio;
      const raw = progressive(base, c.brackets), credit = Math.min(raw, base * P.ratio * c.topPropertyRate), tax = cut(raw - credit);
      return { base, raw, credit, tax, lines: [['종합부동산세', tax], ['농어촌특별세', cut(tax * C.rural)]] };
    });
    return { ...merge(people.map((p) => p.lines), shares), base: sum(people.map((p) => p.base)), raw: sum(people.map((p) => p.raw)), credit: sum(people.map((p) => p.credit)) };
  }
  /* type: one(1세대 1주택), couple(부부가 반씩 가진 한 채), upTo2, from3, corp2, corp3 */
  function houseCts({ type, value, lives = false, liveValue = 0, count = 1, age = 0, holdYears = 0, liveYears = 0 }) {
    const C = R.comprehensive, H = C.house, P = R.property;
    const one = (v, { threshold, deduction, table, flat, credits, houses, imposed }) => {
      if (v <= threshold) return { base: 0, raw: 0, credit: 0, personal: 0, tax: 0 };
      const base = Math.max(0, v - deduction) * C.houseRatio;
      const raw = flat ? base * flat : progressive(base, table);
      const paid = imposed != null ? imposed : progressive(v / houses * P.houseRatio, P.house) * houses;
      const credit = Math.min(raw, paid * (base * P.houseRatio * H.topPropertyRate) / progressive(v * P.houseRatio, P.house));
      const after = raw - credit;
      const personal = credits ? Math.min(H.creditMax, after * Math.min(H.creditRate, tier(age, H.age) + Math.max(tier(liveYears, H.live), tier(holdYears, H.hold)))) : 0;
      return { base, raw, credit, personal, tax: cut(after - personal) };
    };
    const single = { threshold: H.threshold.oneHome, deduction: lives ? H.deduction.live : H.deduction.away, table: H.upTo2, credits: true, houses: 1 };
    let r, how = '';
    if (type === 'one') r = one(value, single);
    else if (type === 'couple') {
      const half = one(value / 2, { threshold: H.threshold.other, deduction: lives ? H.deduction.coupleLive : H.deduction.coupleAway, table: H.upTo2, houses: 1, imposed: progressive(value * P.houseRatio, P.house) / 2 });
      const both = { base: half.base * 2, raw: half.raw * 2, credit: half.credit * 2, personal: 0, tax: half.tax * 2 }, alone = one(value, single);
      r = both.tax <= alone.tax ? both : alone; how = both.tax <= alone.tax ? 'each' : 'alone';
    } else {
      const corp = type.startsWith('corp'), three = type.endsWith('3');
      r = one(value, { threshold: corp ? 0 : H.threshold.other, houses: Math.max(1, count),
        deduction: corp ? 0 : H.deduction.otherBase + H.deduction.otherLive * (value ? Math.min(1, liveValue / value) : 0),
        table: three ? H.from3 : H.upTo2, flat: corp ? (three ? H.corp3 : H.corp2) : 0 });
    }
    const rows = [{ label: '종합부동산세', amount: r.tax }, { label: '농어촌특별세', amount: cut(r.tax * C.rural) }];
    return { ...r, how, rows, total: rows[0].amount + rows[1].amount, each: [rows[0].amount + rows[1].amount], shares: [1] };
  }

  // ── 증여세 ── 받는 사람마다 따로 계산합니다.
  function gift({ value, debt = 0, prior = 0, relation, marriageBirth = false, skip = false, shares = [1] }) {
    const G = R.gift, minor = relation === 'minorChild', child = minor || relation === 'adultChild';
    const people = shares.map((s) => {
      const now = Math.max(0, value * s - debt * s), gross = now + prior;
      const deduction = G.deduction[relation] + (marriageBirth && child ? G.marriageBirth : 0);
      const base = Math.max(0, gross - deduction), oldBase = Math.max(0, prior - G.deduction[relation]);
      let raw = base < G.minBase ? 0 : progressive(base, G.brackets);
      const add = skip && child ? (minor && value * s + prior > G.skipMinorOver ? G.skipMinor : G.skip) : 0;
      const old = oldBase < G.minBase || !base ? 0 : Math.min(progressive(oldBase, G.brackets), raw * oldBase / base);
      const extra = (raw - old) * add, credit = (raw - old + extra) * G.reportCredit;
      return { base, deduction: Math.min(deduction, gross), raw, old, extra, credit, lines: [['증여세', cut(raw - old + extra - credit)]] };
    });
    const t = (k) => sum(people.map((p) => p[k]));
    return { ...merge(people.map((p) => p.lines), shares), base: t('base'), deduction: t('deduction'), raw: t('raw'), old: t('old'), extra: t('extra'), credit: t('credit') };
  }

  // ── 상속세 ──
  function inheritance({ value, debt = 0, financial = 0, spouse = true, spouseGets = 0, children = 0 }) {
    const I = R.inheritance, G = R.gift, net = Math.max(0, value - debt), alone = spouse && children === 0;
    const personal = I.basic + I.perChild * children, general = alone ? personal : Math.max(personal, I.lump);
    const legalShare = spouse ? 1.5 / (1.5 + children) : 0;
    const actual = alone ? net : Math.min(spouseGets, net);
    const spouseDeduction = spouse ? Math.max(I.spouseMin, Math.min(actual, net * legalShare, I.spouseMax)) : 0;
    const f = I.financial, fin = Math.max(0, Math.min(financial, value));
    const finDeduction = fin <= f.small ? fin : Math.min(f.max, Math.max(f.small, fin * f.rate));
    const deduction = Math.min(net, general + spouseDeduction + finDeduction), base = net - deduction;
    const raw = base < G.minBase ? 0 : progressive(base, G.brackets), credit = raw * G.reportCredit, tax = cut(raw - credit);
    return { net, general, spouseDeduction, finDeduction, deduction, base, raw, credit, rows: [{ label: '상속세', amount: tax }], total: tax, each: [tax], shares: [1] };
  }

  // ── 건물 부가가치세 ──
  function vat({ total, included, landValue, buildingValue }) {
    const r = R.vat.rate, all = landValue + buildingValue * (included ? 1 + r : 1);
    const building = all ? total * buildingValue / all : 0, land = all ? total * landValue / all : 0, tax = cut(building * r);
    return { building, land, pay: included ? total : total + tax, rows: [{ label: '건물분 부가가치세', amount: tax }], total: tax, each: [tax], shares: [1] };
  }

  // ── 근저당 설정 등록면허세 ──
  function mortgage({ amount }) {
    const m = R.mortgage, main = amount > 0 ? Math.max(m.min, cut(amount * m.rate)) : 0, edu = cut(main * m.edu);
    return { rows: [{ label: '등록면허세', amount: main }, { label: '지방교육세', amount: edu }], total: main + edu, each: [main + edu], shares: [1] };
  }

  root.TaxEngine = { progressive, acquisitionRates, acquisition, transfer, property, landCts, houseCts, gift, inheritance, vat, mortgage };
})(typeof window !== 'undefined' ? window : globalThis);
