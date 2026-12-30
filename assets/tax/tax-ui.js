/* 세금 계산기 화면. 입력칸과 안내 글은 여기, 세율은 tax-rules.js, 계산식은 tax-engine.js에 있습니다. */
(function () {
  const box = document.getElementById('tax-app');
  if (!box) return;
  const T = window.TaxEngine, R = window.TAX_RULES, E = 1e8;
  const DISCLAIMER = '계산 결과는 참고용 예상 금액입니다. 실제 세금은 개인 사정과 신고 시점에 따라 달라질 수 있으니, 자세한 상담은 법무사와 세무사를 통해 확인하세요.';

  const won = (v) => Math.round(v).toLocaleString('ko-KR') + '원';
  function korean(v) {
    v = Math.round(v);
    if (v < 1e4) return v.toLocaleString('ko-KR') + '원';
    const jo = Math.floor(v / 1e12), eok = Math.floor((v % 1e12) / E), man = Math.floor((v % E) / 1e4);
    return [jo && jo.toLocaleString('ko-KR') + '조', eok && eok.toLocaleString('ko-KR') + '억', man && man.toLocaleString('ko-KR') + '만'].filter(Boolean).join(' ') + ' 원';
  }
  const pct = (r, d = 2) => (Math.round(r * 100 * 10 ** d) / 10 ** d).toLocaleString('ko-KR', { maximumFractionDigits: d }) + '%';

  // 입력칸을 짧게 적기 위한 도우미
  const money = (id, label, value, help, show) => ({ id, label, type: 'money', value, help, show });
  const years = (id, label, value, help, show, unit) => ({ id, label, type: 'years', value, help, show, unit });
  const pick = (id, label, options, help, show) => ({ id, label, type: 'select', options, value: options[0][0], help, show });
  const check = (id, label, help, show, value = false) => ({ id, label, type: 'check', value, help, show });
  const owners = (label = '몇 명의 이름으로 하나요') => ({ id: 'owners', label, type: 'owners', value: '1' });

  const TABS = [
    { id: 'acquisition', name: '취득세', sub: '사거나, 받거나, 새로 지을 때',
      fields: [
        pick('kind', '어떻게 갖게 되나요', [['buy', '건물·상가·공장·땅을 살 때'], ['buyHouse', '집을 살 때'], ['buyFarm', '농지를 살 때'], ['gift', '건물·땅을 증여받을 때'], ['giftHouse', '집을 증여받을 때'], ['inherit', '건물·땅·집을 상속받을 때'], ['inheritNoHome', '집 없는 세대가 집 한 채를 상속받을 때'], ['inheritFarm', '농지를 상속받을 때'], ['build', '건물을 새로 짓거나 늘려 지을 때'], ['remodel', '면적은 그대로 두고 크게 고칠 때']]),
        money('price', (v) => ({ build: '공사에 든 비용', remodel: '공사에 든 비용', gift: '시세로 본 가격', giftHouse: '시세로 본 가격', inherit: '공시가격(시가표준액)', inheritFarm: '공시가격(시가표준액)', inheritNoHome: '공시가격(시가표준액)' }[v.kind] || '사는 가격'), 50,
          (v) => ({ build: '설계비, 감리비처럼 짓는 데 들어간 비용도 더합니다.', remodel: '대수선처럼 취득세 대상이 되는 공사 비용입니다.', gift: '비슷한 거래나 감정 가격이 없으면 공시가격을 씁니다.', giftHouse: '비슷한 거래나 감정 가격이 없으면 공시가격을 씁니다.' }[v.kind] || (v.kind.startsWith('inherit') ? '상속은 시세가 아니라 공시가격으로 계산합니다.' : '건물분 부가가치세는 빼고 적어 주세요.'))),
        pick('houseTax', '사고 나면 집이 몇 채인가요', [['normal', '1채, 또는 조정대상지역 밖의 2채'], ['heavy8', '조정대상지역에서 2채째, 그 밖에서 3채째'], ['heavy12', '조정대상지역에서 3채째부터, 그 밖에서 4채째부터'], ['heavy12c', '법인이 살 때']], '잠깐 두 채가 되는 이사라면 첫 번째를 고르세요. 서울 전체가 조정대상지역인지는 살 때 다시 확인해야 합니다.', (v) => v.kind === 'buyHouse'),
        check('giftHeavy', '조정대상지역의 공시가격 3억 원 이상인 집', '1세대 1주택자가 배우자나 부모·자녀에게 주는 집이면 표시하지 마세요.', (v) => v.kind === 'giftHouse'),
        check('small', '전용 85㎡ 이하인 집', '농어촌특별세가 빠집니다.', (v) => ['buyHouse', 'giftHouse', 'inherit', 'build'].includes(v.kind)),
        pick('corp', '법인이 서울 같은 과밀억제권역에서 하나요', [['none', '아니요, 또는 개인입니다'], ['city', '법인이나 지점을 세우거나 옮겨 온 지 5년이 안 됐습니다'], ['hq', '본점으로 쓸 건물을 새로 짓습니다'], ['both', '5년이 안 됐고, 본점도 새로 짓습니다']], '이미 있는 건물을 사서 본점으로 쓰는 경우는 새로 짓는 것이 아닙니다.', (v) => v.kind === 'buy' || v.kind === 'build'),
        owners()
      ],
      run(v) {
        const r = T.acquisition({ ...v, houseTax: v.houseTax.replace('heavy12c', 'heavy12') });
        return { r, head: '내야 할 세금(합계)', facts: [['취득세율', pct(r.rates.main)], ['지방교육세·농특세까지', pct(r.rate, 3)]],
          notes: ['생애 최초, 창업, 산업단지 같은 감면은 넣지 않았습니다. 해당하면 줄어들 수 있습니다.',
            v.corp !== 'none' && (v.kind === 'buy' || v.kind === 'build') && '법인은 업종과 건물의 쓰임, 산업단지 여부에 따라 높은 세율에서 빠질 수 있습니다. 계약 전에 꼭 확인하세요.',
            v.kind === 'buy' && '골프장, 유흥주점이 있는 건물은 더 높은 세율이 붙습니다.',
            v.kind === 'buyHouse' && '공시가격이 낮은 집처럼 높은 세율에서 빠지는 집이 있습니다.',
            (v.kind === 'gift' || v.kind === 'giftHouse') && '대출이나 보증금을 함께 넘겨받으면 그 부분은 사는 것으로 보아 계산이 달라질 수 있습니다.',
            v.kind === 'inherit' && '여기는 농지가 아닌 부동산 기준입니다.',
            v.kind === 'build' && '땅을 살 때 내는 취득세는 따로 계산해 주세요.'] };
      } },

    { id: 'transfer', name: '양도소득세', sub: '팔고 남은 이익에 내는 세금',
      fields: [
        pick('kind', '무엇을 파나요', [['building', '건물·상가·공장과 그 땅, 사업에 쓰는 땅'], ['nonBiz', '비워 둔 땅(비사업용 토지)'], ['home1', '한 채뿐인 집(1세대 1주택)'], ['home', '그 밖의 집']], (v) => ({ nonBiz: '나대지, 직접 농사짓지 않는 농지 등이 해당합니다.', home1: '2년 이상 보유하는 등 비과세 조건을 갖춘 집일 때 고르세요. 집을 살 때 조정대상지역이었다면 2년 이상 살기도 해야 합니다.', home: '여러 채를 가진 분이 조정대상지역의 집을 팔면 이 결과보다 많이 나올 수 있습니다.' }[v.kind] || '')),
        money('price', '파는 가격', 80), money('cost', '산 가격', 50, '상속이나 증여로 받았다면 그때 신고한 가격을 적습니다. 건물 감가상각비를 비용으로 처리했다면 그만큼 뺀 가격입니다.'),
        money('expense', '들어간 비용', 3, '살 때 낸 취득세와 중개보수, 가치를 높인 공사비, 팔 때 중개보수 등'),
        years('holdYears', '가지고 있던 기간', 10, '만으로 채운 햇수. 1년이 안 되면 0. 상속받았다면 돌아가신 날부터 셉니다.'),
        years('liveYears', '실제로 산 기간', 5, '만으로 채운 햇수', (v) => v.kind === 'home1'),
        owners()
      ],
      check: (v) => (v.kind === 'home1' && v.holdYears < 2 ? '2년 이상 가지고 있어야 비과세 조건이 됩니다. 2년이 안 됐다면 ‘그 밖의 집’을 골라 주세요.' : v.kind === 'home1' && v.liveYears > v.holdYears ? '산 기간이 가지고 있던 기간보다 깁니다.' : ''),
      run(v) {
        const r = T.transfer(v);
        return { r, head: '내야 할 세금(합계)', empty: r.loss ? '남은 이익이 없어 낼 세금이 없습니다.' : r.exempt ? '파는 가격이 12억 원 이하라 비과세입니다.' : '',
          facts: [['남은 이익', korean(r.gain)], v.kind === 'home1' && ['12억 원 초과분 이익', korean(r.taxableGain)], [`장기보유특별공제 ${pct(r.longRate, 0)}`, '-' + korean(r.longDeduction)], ['기본공제', (v.shares.length > 1 ? '한 사람당 ' : '') + korean(r.basic)], ['세금을 매기는 금액', korean(r.base)]],
          notes: [v.kind === 'home' && '여러 채를 가진 분이 조정대상지역의 집을 팔면 세율이 더해지고 장기보유특별공제도 빠질 수 있습니다. 이 결과보다 많이 나올 수 있으니 팔기 전에 꼭 확인하세요.', '2027년에 파는 경우입니다. 2028년부터는 집의 장기보유 공제와 비워 둔 땅의 세율이 바뀝니다.', v.holdYears < 2 && '상속받은 지 2년이 안 됐더라도 돌아가신 분이 오래 가지고 있었다면 이보다 낮은 세율을 쓸 수 있습니다.', '판 달의 말일부터 2개월 안에 신고합니다.', '같은 해에 다른 부동산도 팔면 합쳐서 다시 계산합니다.',
            '배우자나 부모에게 증여받은 지 10년이 안 됐다면 증여한 사람이 산 가격으로 계산할 수 있습니다.',
            v.kind === 'home1' && v.liveYears >= 10 && v.price <= 30 * E && (v.shares.length > 1 ? '10년 이상 산 집의 2,500만 원 기본공제는 공동 명의에 나누는 방법이 정해지지 않아 250만 원으로 계산했습니다.' : '10년 이상 산 집이라 기본공제 2,500만 원을 넣었습니다. 가족 등 가까운 관계에 팔면 250만 원입니다.'),
            '법인이 팔면 양도소득세가 아니라 법인세를 냅니다.'] };
      } },

    { id: 'property', name: '재산세', sub: '해마다 내는 보유세',
      fields: [
        pick('use', '무엇을 가지고 있나요', [['building', '상가·사무실 같은 건물과 땅'], ['factory', '공장과 땅'], ['land', '비워 둔 땅(나대지)'], ['house', '집']], (v) => '매년 6월 1일에 가진 사람이 냅니다.' + (v.use === 'land' ? ' 농사짓는 농지, 목장, 일부 임야는 세율이 훨씬 낮아 이 결과와 다릅니다.' : '')),
        money('building', '건물 시가표준액', 20, '위택스나 서울시 이택스에서 볼 수 있습니다. 시세가 아닙니다.', (v) => v.use === 'building' || v.use === 'factory'),
        money('land', '땅 공시지가 합계', 60, '개별공시지가에 면적을 곱한 금액입니다.', (v) => v.use !== 'house'),
        money('house', '집 공시가격', 10, '부동산공시가격알리미에서 볼 수 있습니다.', (v) => v.use === 'house'),
        pick('landType', '공장이 어디에 있나요', [['factory', '산업단지, 공업지역, 읍·면'], ['separate', '그 밖의 시내'], ['zone', '시내 주거지역']], '', (v) => v.use === 'factory'),
        pick('fire', '건물 층수와 용도', [['1', '3층 이하 일반 건물'], ['2', '4~10층, 또는 공장·영업용 창고·학원·병원·숙박·판매시설 등'], ['3', '11층 이상, 또는 큰 공장·마트·백화점·호텔 등']], (v) => '지하층과 옥탑은 층수에서 뺍니다. 지역자원시설세가 달라집니다.' + (v.use === 'factory' ? ' 연면적 1만 5천㎡ 이상인 공장은 세 번째를 고르세요. 작은 공장은 첫 번째에 해당할 수도 있습니다.' : ''), (v) => v.use === 'building' || v.use === 'factory'),
        check('city', '도시지역에 있음', '서울은 대부분 해당합니다.', null, true),
        owners()
      ],
      run(v) {
        const f = v.use === 'factory', landType = f ? (v.landType === 'factory' ? 'factory' : 'separate') : v.use === 'land' ? 'general' : 'separate';
        const r = T.property({ ...v, building: v.use === 'land' ? 0 : v.building, landType, factoryRate: f && v.landType === 'zone', fire: +v.fire });
        r.rows = r.rows.filter((x) => x.amount || !/건물|토지|자원/.test(x.label));
        return { r, head: '1년에 내는 금액(합계)', facts: [],
          notes: [v.use === 'land' && '농사짓는 농지나 목장, 일부 임야라면 실제 세금이 이보다 훨씬 적을 수 있습니다.', '같은 시·군·구에 가진 땅이 더 있으면 합쳐서 계산해 세금이 늘 수 있습니다.', '지난해보다 크게 오르지 않게 막는 한도는 넣지 않았습니다.',
            v.use === 'building' && '땅이 건물에 비해 지나치게 넓으면 넘는 부분은 빈 땅처럼 계산합니다.',
            v.use === 'house' && '한 채만 가진 분에게 주던 낮은 기준이 2027년에도 이어지는지 아직 정해지지 않아 일반 기준으로 계산했습니다. 이어지면 줄어듭니다. 집에 붙는 지역자원시설세도 따로 있습니다.',
            '한 사람이 가진 공시가격 합계가 건물에 딸린 땅은 80억 원, 빈 땅은 5억 원, 집은 9억 원(한 채뿐이면 14억 원)을 넘으면 종합부동산세도 확인해 보세요.'] };
      } },

    { id: 'comprehensive', name: '종합부동산세', sub: '공시가격이 큰 경우의 보유세',
      fields: [
        pick('target', '무엇을 가지고 있나요', [['separate', '상가·사무실·공장 건물에 딸린 땅'], ['general', '비워 둔 땅'], ['one', '집 한 채(1세대 1주택)'], ['couple', '부부가 반씩 가진 집 한 채'], ['upTo2', '집 두 채 이하'], ['from3', '집 세 채 이상'], ['corp2', '법인이 가진 집 두 채 이하'], ['corp3', '법인이 가진 집 세 채 이상']], '상가나 사무실 건물에는 붙지 않고, 그 땅에만 붙습니다.'),
        money('value', '전국에 가진 공시가격 합계', 150, (v) => ({ separate: '같은 종류의 땅끼리 더합니다. 6월 1일 기준입니다.', general: '같은 종류의 땅끼리 더합니다. 6월 1일 기준입니다.', one: '집 한 채의 공시가격입니다. 6월 1일 기준입니다.', couple: '집 한 채 전체의 공시가격입니다. 6월 1일 기준입니다.', upTo2: '한 사람 이름으로 된 집만 더하세요. 공동 명의는 내 지분만큼만 넣고, 부부도 한 사람씩 따로 계산합니다.', from3: '한 사람 이름으로 된 집만 더하세요. 공동 명의는 내 지분만큼만 넣고, 부부도 한 사람씩 따로 계산합니다.' }[v.target] || '법인 이름으로 된 집을 모두 더합니다. 6월 1일 기준입니다.')),
        check('lives', '그 집에 살고 있음', '공제가 2억 원(부부는 각각 3억 원) 커집니다.', (v) => v.target === 'one' || v.target === 'couple', true),
        money('liveValue', '그중 살고 있는 집의 공시가격', 0, '살고 있는 집이 없으면 0', (v) => v.target === 'upTo2' || v.target === 'from3'),
        years('count', '집은 몇 채인가요', 2, '채마다 공시가격이 같다고 보고 계산합니다.', (v) => /upTo2|from3|corp/.test(v.target), '채'),
        years('age', '나이', 60, (v) => v.target === 'couple' ? '60세부터 공제가 있습니다. 나이와 기간은 부부 중 한 사람이 대표로 낼 때만 쓰이니, 대표로 낼 사람을 기준으로 적어 주세요.' : '60세부터 공제가 있습니다.', (v) => v.target === 'one' || v.target === 'couple', '세'),
        years('holdYears', '가지고 있던 기간', 10, '5년부터 공제가 있습니다.', (v) => v.target === 'one' || v.target === 'couple'),
        years('liveYears', '실제로 산 기간', 5, '5년부터 공제가 있습니다.', (v) => v.target === 'one' || v.target === 'couple'),
        { ...owners('몇 명의 이름으로 가지고 있나요'), show: (v) => v.target === 'separate' || v.target === 'general' }
      ],
      check: (v) => {
        if (/one|couple/.test(v.target) && v.liveYears > v.holdYears) return '산 기간이 가지고 있던 기간보다 깁니다.';
        if (/upTo2|corp2/.test(v.target) && (v.count < 1 || v.count > 2)) return '집 수를 1채나 2채로 적어 주세요.';
        if (/from3|corp3/.test(v.target) && v.count < 3) return '집 수를 3채 이상으로 적어 주세요.';
        return /upTo2|from3/.test(v.target) && v.liveValue > v.value ? '살고 있는 집의 공시가격이 합계보다 큽니다.' : '';
      },
      run(v) {
        const land = v.target === 'separate' || v.target === 'general';
        const r = land ? T.landCts({ type: v.target, value: v.value, shares: v.shares }) : T.houseCts({ ...v, type: v.target });
        return { r, head: '1년에 내는 금액(합계)', empty: r.total ? '' : '기준 금액을 넘지 않아 낼 종합부동산세가 없습니다.',
          facts: [['세금을 매기는 금액', korean(r.base)], ['계산한 세금', korean(r.raw)], ['이미 낸 재산세만큼 빼기', '-' + korean(r.credit)], r.personal > 0 && ['나이·기간 공제', '-' + korean(r.personal)]],
          notes: ['재산세와 따로 내는 금액입니다. 재산세도 함께 계산해 보세요.', /corp/.test(v.target) ? '법인이 가진 집에는 세금이 지난해보다 크게 늘지 않게 막는 한도가 없습니다. 공익법인처럼 다른 세율을 쓰는 법인은 결과가 다릅니다.' : '재산세와 더한 금액이 지난해의 1.5배를 넘지 않게 막는 한도는 넣지 않았습니다.',
            !land && '집은 공시가격에서 공제를 뺀 금액의 70%에 세금을 매기는 것으로 계산했습니다. 70%는 법이 정한 가장 낮은 비율이고, 2027년 비율은 시행령에서 정해집니다.',
            r.how === 'each' && '부부가 따로 내는 쪽이 적어 그 금액을 보여 드립니다.', r.how === 'alone' && '한 사람이 1주택자로 내는 쪽이 적어 그 금액을 보여 드립니다. 9월에 신청해야 합니다.',
            land && '집이나 다른 종류의 땅은 따로 계산해서 더합니다.', v.target === 'separate' && '산업단지나 공업지역의 공장 땅처럼 재산세를 따로 매기는 땅에는 붙지 않습니다.',
            /upTo2|from3/.test(v.target) && '임대주택처럼 합산에서 빠지는 집은 넣지 마세요.'] };
      } },

    { id: 'gift', name: '증여세', sub: '살아 계실 때 주고받을 때',
      fields: [
        money('value', '주려는 재산의 시세', 20, '받는 사람이 여럿이면 모두 더한 금액입니다.'),
        pick('relation', '받는 사람은 누구인가요', [['adultChild', '자녀·손주(성년)'], ['minorChild', '자녀·손주(미성년)'], ['spouse', '배우자'], ['parent', '부모·조부모'], ['relative', '며느리·사위, 형제자매 등 친척'], ['other', '그 밖의 사람']], '며느리·사위는 인척이라 1,000만 원을 공제합니다.'),
        money('debt', '함께 넘기는 대출·보증금', 0, '실제로 받는 사람이 갚는 빚만 적어 주세요.'),
        money('prior', '10년 안에 이미 준 재산(한 사람당)', 0, '같은 사람에게서 받은 것입니다. 부모는 두 분을 합칩니다.'),
        check('skip', '손주에게 바로 줌', '세금이 30%, 미성년자가 20억 원 넘게 받으면 40% 더해집니다.', (v) => /Child/.test(v.relation)),
        check('marriageBirth', '혼인 또는 출산 2년 이내', '1억 원을 더 공제합니다. 혼인은 신고일 앞뒤 2년입니다.', (v) => /Child/.test(v.relation)),
        owners('몇 명이 받나요')
      ],
      check: (v) => (v.debt > v.value ? '넘기는 빚이 재산보다 큽니다.' : ''),
      run(v) {
        const r = T.gift(v);
        return { r, head: '받는 사람이 낼 세금(합계)', empty: r.total ? '' : '공제 안에 들어와 낼 증여세가 없습니다.',
          facts: [['공제', '-' + korean(r.deduction)], ['세금을 매기는 금액', korean(r.base)], ['계산한 세금', korean(r.raw)], r.extra > 0 && ['손주에게 줄 때 더하는 금액', korean(r.extra)], r.old > 0 && ['지난 증여 때 세금만큼 빼기', '-' + korean(r.old)], ['기한 안에 신고하면 3% 빼기', '-' + korean(r.credit)]],
          notes: ['건물이나 땅을 공시가격으로 신고하면 국세청이 감정평가를 받아 세금을 더 매길 수 있습니다. 시세를 모르면 감정평가부터 알아보세요.', '증여받은 달의 말일부터 3개월 안에 신고하는 것으로 계산했습니다.', '부동산을 받으면 취득세를 따로 냅니다.',
            v.debt > 0 && '넘긴 빚만큼은 준 사람이 판 것으로 보아 양도소득세가 나올 수 있습니다. 가족 사이의 빚은 실제로 갚는다는 자료가 필요합니다.',
            v.prior > 0 && '지난 증여는 한 번에 받았고 지금과 같은 공제를 썼다고 보고 계산했습니다.'] };
      } },

    { id: 'inheritance', name: '상속세', sub: '돌아가신 뒤 물려받을 때',
      fields: [
        money('value', '물려받는 재산 전체의 시세', 50, '부동산, 예금, 보험금을 모두 더합니다.'),
        money('debt', '빚과 장례비', 2, '대출, 돌려줄 보증금, 밀린 세금 등. 장례비는 1,000만 원까지, 봉안·자연장 비용은 500만 원까지만 넣습니다.'),
        money('financial', '그중 예금·주식 등 금융재산', 3, '금융기관 빚을 뺀 금액입니다.'),
        years('children', '자녀 수', 2, '', null, '명'),
        check('spouse', '배우자가 있음', '', null, true),
        money('spouseGets', '배우자가 실제로 받는 금액', 15, '빚을 뺀 금액. 정하지 않았다면 0을 넣어 보세요.', (v) => v.spouse && v.children > 0)
      ],
      check: (v) => (v.financial > v.value ? '금융재산이 전체 재산보다 큽니다.' : v.spouse && v.children > 0 && v.spouseGets > Math.max(0, v.value - v.debt) ? '배우자가 받는 금액이 전체보다 큽니다.' : ''),
      run(v) {
        const r = T.inheritance(v);
        return { r, head: '가족이 함께 낼 세금(합계)', empty: r.total ? '' : '공제 안에 들어와 낼 상속세가 없습니다.',
          facts: [['빚을 뺀 재산', korean(r.net)], ['기본·자녀 공제', '-' + korean(r.general)], v.spouse && ['배우자 공제', '-' + korean(r.spouseDeduction)], r.finDeduction > 0 && ['금융재산 공제', '-' + korean(r.finDeduction)], ['세금을 매기는 금액', korean(r.base)], ['기한 안에 신고하면 3% 빼기', '-' + korean(r.credit)]],
          notes: ['건물이나 땅을 공시가격으로 신고하면 국세청이 감정평가를 받아 세금을 더 매길 수 있습니다. 시세를 모르면 감정평가부터 알아보세요.', '돌아가신 달의 말일부터 6개월 안에 신고하는 것으로 계산했습니다.', '자녀를 건너뛰어 손주가 물려받으면 세금이 더해집니다.', '돌아가시기 전 10년 안에 가족에게, 5년 안에 다른 사람에게 준 재산이 있으면 더해야 합니다. 이 계산에는 들어 있지 않아 실제 세금이 더 많을 수 있습니다.',
            '함께 살던 집, 가업, 농지, 장애인·미성년자 공제는 넣지 않았습니다. 해당하면 줄어들 수 있습니다.',
            v.spouse && v.children < 1 && '자녀도 부모도 없이 배우자 혼자 물려받는 경우로 계산했습니다.', '상속받은 부동산에는 취득세도 나옵니다.'] };
      } },

    { id: 'vat', name: '건물 부가가치세', sub: '상가·사무실을 사고팔 때',
      fields: [
        money('total', '매매가격', 100), pick('included', '부가가치세가 들어 있나요', [['no', '아니요, 따로 냅니다'], ['yes', '네, 들어 있습니다']]),
        money('landValue', '땅 공시지가 합계', 60, '개별공시지가에 면적을 곱한 금액입니다.'),
        money('buildingValue', '건물 기준시가', 20, '홈택스에서 볼 수 있습니다. 재산세의 시가표준액과 다릅니다.')
      ],
      check: (v) => (v.landValue + v.buildingValue > 0 ? '' : '땅 공시지가와 건물 기준시가를 적어 주세요.'),
      run(v) {
        const r = T.vat({ ...v, included: v.included === 'yes' });
        return { r, head: '건물분 부가가치세', facts: [['땅값으로 본 금액(세금 없음)', korean(r.land)], ['건물값으로 본 금액', korean(r.building)], ['주고받는 돈 전체', korean(r.pay)]],
          notes: ['파는 사람이 일반과세자일 때입니다. 사는 사람도 일반과세자이고 과세 사업에 쓰면 돌려받을 수 있습니다.', '임대 사업을 통째로 넘기는 포괄양수도라면 내지 않을 수 있습니다.', '계약서에 땅값과 건물값을 나눠 적었다면 그 금액이 먼저입니다. 다만 공시가격이나 감정 가격 비율로 나눈 금액과 30% 이상 차이 나면 인정되지 않을 수 있습니다.', '감정평가를 받았다면 공시가격 대신 감정 가격 비율로 나눕니다.', '집으로 쓰는 부분은 이 계산에 넣지 마세요.'] };
      } },

    { id: 'mortgage', name: '대출 등기 세금', sub: '근저당을 설정할 때',
      fields: [money('amount', '채권최고액', 36, '보통 대출금의 110~130%입니다. 대출 서류에 적혀 있습니다.')],
      run(v) {
        return { r: T.mortgage(v), head: '등기할 때 내는 세금(합계)', facts: [], notes: ['은행과 돈을 빌리는 사람 중 누가 내는지는 대출 약정에서 확인하세요.', '법무사 보수와 국민주택채권 비용은 따로입니다.'] };
      } },

    { id: 'others', name: '그 밖의 세금', sub: '언제 내는지 알아보기',
      list: [
        ['임대소득에 내는 세금', '임대료를 받으면 개인은 종합소득세, 법인은 법인세를 냅니다. 다른 소득과 합쳐 세율이 정해집니다.'],
        ['임대료 부가가치세', '상가와 사무실 임대료에는 10%가 붙습니다. 집 임대료에는 붙지 않습니다.'],
        ['법인이 팔 때의 세금', '이익은 법인세로 냅니다. 집이나 비워 둔 땅을 팔면 추가로 내는 세금이 있습니다.'],
        ['재개발·재건축 조합원의 세금', '새 건물을 받을 때 취득세, 입주권을 팔 때 양도소득세가 나옵니다. 권리가액과 분담금, 사업 단계에 따라 크게 달라집니다.'],
        ['재건축부담금', '세금은 아니지만, 재건축으로 오른 집값의 일부를 내는 부담금입니다.'],
        ['개발부담금', '땅의 쓰임을 바꾸거나 개발해서 오른 땅값의 일부를 내는 부담금입니다. 공장부지와 개발부지에서 확인합니다.'],
        ['과밀부담금', '서울에 큰 업무·판매시설을 새로 짓거나 늘릴 때 내는 부담금입니다.'],
        ['공유물 나누기', '함께 가진 부동산을 지분대로 나누면 낮은 취득세율이 적용됩니다. 자기 지분보다 더 가져가면 그만큼 세금이 달라집니다.'],
        ['법인 주식으로 살 때', '부동산을 가진 회사의 주식을 절반 넘게 사면 부동산을 산 것처럼 취득세를 낼 수 있습니다.'],
        ['인지세와 국민주택채권', '계약서를 쓸 때 인지세를 내고, 등기할 때 국민주택채권을 삽니다.']
      ] }
  ];
  // 고르는 항목에 따라 예시 숫자를 바꿉니다. 직접 고친 칸은 그대로 둡니다.
  const EXAMPLES = {
    'comprehensive.target': { separate: { value: 150 }, general: { value: 30 }, one: { value: 20 }, couple: { value: 30 }, upTo2: { value: 30, count: 2 }, from3: { value: 40, count: 3 }, corp2: { value: 20, count: 2 }, corp3: { value: 40, count: 3 } },
    'property.use': { building: { fire: '1' }, factory: { fire: '2' } }
  };
  const TAB_LAW = { acquisition: 'acquisition', transfer: 'transfer', property: 'property', comprehensive: 'comprehensive', gift: 'gift', inheritance: 'inheritance', vat: 'vat', mortgage: 'mortgage' };

  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const get = (x, v) => (typeof x === 'function' ? x(v) : x);
  const inputCls = 'w-full px-3.5 py-2.5 rounded-lg bg-white border border-stone-300 text-ink text-[15px] focus:outline-none focus:border-goldInk focus:ring-1 focus:ring-goldInk';
  const state = {}, touched = new Set();
  TABS.forEach((t) => { state[t.id] = { custom: '60, 40' }; (t.fields || []).forEach((f) => { state[t.id][f.id] = f.value; }); });
  let current = TABS[0];

  // 화면 뼈대
  const tabs = el('div', 'tax-tabs'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', '세금 고르기');
  const panel = el('div', 'min-w-0'); panel.id = 'tax-panel'; panel.setAttribute('role', 'tabpanel');
  box.append(tabs, panel);
  TABS.forEach((t) => {
    const b = el('button', 'tax-tab'); b.type = 'button'; b.id = 'tax-tab-' + t.id; b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'tax-panel');
    b.append(el('span', 'block text-[15px] font-semibold', t.name), el('span', 'tax-tab-sub block text-xs mt-0.5', t.sub));
    b.addEventListener('click', () => open(t));
    b.addEventListener('keydown', (e) => {
      const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!d) return;
      e.preventDefault(); const next = TABS[(TABS.indexOf(t) + d + TABS.length) % TABS.length]; open(next); document.getElementById('tax-tab-' + next.id).focus();
    });
    tabs.append(b);
  });

  function disclaimer() { return el('p', 'tax-disclaimer', DISCLAIMER); }

  function open(t) {
    current = t;
    TABS.forEach((x) => { const b = document.getElementById('tax-tab-' + x.id), on = x === t; b.classList.toggle('is-on', on); b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
    panel.setAttribute('aria-labelledby', 'tax-tab-' + t.id);
    panel.replaceChildren();
    if (t.list) {
      const card = el('div', 'bg-white border border-stone-200 rounded-2xl p-6 sm:p-8');
      card.append(el('h3', 'text-lg font-semibold text-ink', t.name), el('p', 'text-sm text-inkMuted mt-1 mb-5 leading-relaxed', '사정에 따라 금액이 크게 달라져 숫자 대신 언제 내는지만 적었습니다.'));
      const dl = el('dl', 'grid sm:grid-cols-2 gap-x-8 gap-y-5');
      t.list.forEach(([a, b]) => { const d = el('div', 'border-t border-stone-200 pt-3'); d.append(el('dt', 'text-[15px] font-semibold text-ink', a), el('dd', 'text-sm text-inkMuted mt-1 leading-relaxed', b)); dl.append(d); });
      card.append(dl); panel.append(card, disclaimer()); return;
    }
    const grid = el('div', 'grid grid-cols-1 lg:grid-cols-2 gap-5 items-start');
    const form = el('form', 'bg-white border border-stone-200 rounded-2xl p-6 sm:p-7'); form.addEventListener('submit', (e) => e.preventDefault());
    form.append(el('h3', 'text-lg font-semibold text-ink mb-5', t.name + ' 계산하기'));
    const fields = el('div', 'space-y-4'); form.append(fields);
    const result = el('div', 'bg-navyDeep text-white rounded-2xl p-6 sm:p-7'); result.id = 'tax-result';
    grid.append(form, result); panel.append(grid, disclaimer());
    t.fields.forEach((f) => fields.append(field(t, f)));
    refresh();
  }

  function field(t, f) {
    const s = state[t.id], wrap = el('div'); wrap.dataset.field = f.id;
    const id = `tax-${t.id}-${f.id}`, help = el('p', 'text-xs text-inkMuted mt-1.5 leading-relaxed'); help.id = id + '-help'; help.dataset.help = '';
    if (f.type === 'check') {
      const l = el('label', 'flex items-center gap-2.5 text-sm text-ink cursor-pointer'), c = el('input', 'w-4 h-4 accent-[#8A5F0F]');
      c.type = 'checkbox'; c.id = id; c.checked = s[f.id]; c.setAttribute('aria-describedby', help.id); c.addEventListener('change', () => { s[f.id] = c.checked; refresh(); });
      l.append(c, el('span', '', f.label)); wrap.append(l, help); return wrap;
    }
    const label = el('label', 'block text-sm font-medium text-ink mb-1.5'); label.htmlFor = id; label.dataset.label = ''; wrap.append(label);
    if (f.type === 'select' || f.type === 'owners') {
      const sel = el('select', inputCls); sel.id = id; sel.setAttribute('aria-describedby', help.id);
      const opts = f.type === 'owners' ? [['1', '한 명'], ['2', '두 명이 똑같이'], ['3', '세 명이 똑같이'], ['4', '네 명이 똑같이'], ['x', '지분을 직접 적기']] : f.options;
      opts.forEach(([v, n]) => { const o = el('option', '', n); o.value = v; sel.append(o); });
      sel.value = s[f.id]; sel.addEventListener('change', () => {
        s[f.id] = sel.value; touched.add(id);
        Object.entries((EXAMPLES[`${t.id}.${f.id}`] || {})[sel.value] || {}).forEach(([k, x]) => {
          if (touched.has(`tax-${t.id}-${k}`)) return;
          s[k] = x; document.getElementById(`tax-${t.id}-${k}`).value = x;
        });
        refresh();
      }); wrap.append(sel);
      if (f.type === 'owners') {
        const x = el('input', inputCls + ' mt-2'); x.type = 'text'; x.value = s.custom; x.dataset.custom = ''; x.setAttribute('aria-label', '지분 비율(%)'); x.placeholder = '예: 60, 40';
        x.addEventListener('input', () => { s.custom = x.value; refresh(); }); wrap.append(x);
      }
      wrap.append(help); return wrap;
    }
    const row = el('div', 'relative'), i = el('input', inputCls + ' pr-14'); i.id = id; i.type = 'text'; i.inputMode = f.type === 'money' ? 'decimal' : 'numeric'; i.autocomplete = 'off';
    i.value = s[f.id]; i.setAttribute('aria-describedby', help.id);
    i.addEventListener('input', () => { touched.add(id); s[f.id] = i.value; refresh(); });
    row.append(i, el('span', 'absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-inkMuted pointer-events-none', f.type === 'money' ? '억 원' : f.unit || '년'));
    wrap.append(row);
    if (f.type === 'money') { const read = el('p', 'text-xs font-medium text-goldInk mt-1.5'); read.dataset.read = ''; wrap.append(read); }
    wrap.append(help); return wrap;
  }

  // 글자로 적은 값을 계산에 쓸 값으로 바꿉니다.
  function read(t) {
    const s = state[t.id], v = {}; let error = '';
    t.fields.forEach((f) => {
      if (f.type === 'money' || f.type === 'years') {
        const raw = String(s[f.id]).replace(/[,\s]/g, ''), n = raw === '' ? 0 : /^\d*\.?\d*$/.test(raw) && raw !== '.' ? +raw : NaN;
        v[f.id] = f.type === 'money' ? Math.round(n * E) : Math.floor(n);
      } else v[f.id] = s[f.id];
    });
    t.fields.forEach((f) => {
      const seen = !f.show || f.show(v);
      if (seen && !error && Number.isNaN(v[f.id])) error = `‘${get(f.label, v)}’에는 숫자만 적어 주세요.`;
      if (seen && !error && f.type === 'money' && v[f.id] > 1e14) error = '100조 원보다 작은 금액을 적어 주세요.';
      if (!seen && (f.type === 'money' || f.type === 'years')) v[f.id] = 0;
      if (!seen && f.type === 'check') v[f.id] = false;
      if (!seen && f.type === 'select') v[f.id] = f.options[0][0];
      if (f.type === 'owners') {
        if (!seen || s.owners === '1') v.shares = [1];
        else if (s.owners !== 'x') v.shares = Array(+s.owners).fill(1 / +s.owners);
        else {
          const p = s.custom.split(/[,\s/]+/).filter(Boolean).map((x) => parseFloat(x)), sum = p.reduce((a, b) => a + b, 0);
          if (p.length < 2 || p.length > 10 || p.some((x) => !(x > 0)) || Math.abs(sum - 100) > 1) error = error || '지분은 60, 40처럼 더해서 100이 되게 적어 주세요.';
          v.shares = p.map((x) => x / sum);
        }
      }
    });
    return { v, error: error || (t.check ? t.check(v) : '') };
  }

  function refresh() {
    const t = current, { v, error } = read(t);
    t.fields.forEach((f) => {
      const w = panel.querySelector(`[data-field="${f.id}"]`);
      w.classList.toggle('hidden', !!f.show && !f.show(v));
      const h = w.querySelector('[data-help]'), l = w.querySelector('[data-label]'), r = w.querySelector('[data-read]'), x = w.querySelector('[data-custom]');
      const text = f.type === 'owners' && state[t.id].owners === 'x' ? '한 사람씩 쉼표로 나눠 적습니다. 세금은 사람마다 따로 계산합니다.' : get(f.help, v) || '';
      h.textContent = text; h.classList.toggle('hidden', !text);
      if (l) l.textContent = get(f.label, v);
      if (r) r.textContent = v[f.id] > 0 ? korean(v[f.id]) : '';
      if (x) x.classList.toggle('hidden', state[t.id].owners !== 'x');
    });
    const out = document.getElementById('tax-result'); out.replaceChildren();
    const badge = el('div', 'flex items-center justify-between gap-3 mb-5');
    badge.append(el('span', 'text-sm text-amberSoft font-medium', '예상 금액'), el('span', 'text-xs text-white/70 border border-white/20 rounded-full px-2.5 py-1', R.asOfLabel)); out.append(badge);
    if (error) { const p = el('p', 'text-[15px] leading-relaxed text-white', error); p.setAttribute('role', 'alert'); out.append(p); return; }
    const o = t.run(v), r = o.r;
    const live = el('div'); live.setAttribute('aria-live', 'polite');
    live.append(el('p', 'text-sm text-white/75', o.head), el('p', 'text-[26px] sm:text-3xl font-bold text-amberSoft mt-1 leading-tight', r.total ? '약 ' + korean(r.total) : '0원'));
    if (o.empty) live.append(el('p', 'text-sm text-white/85 mt-2 leading-relaxed', o.empty)); out.append(live);
    const table = (rows, cls) => { const d = el('dl', cls); rows.filter(Boolean).forEach(([a, b]) => { const x = el('div', 'flex justify-between gap-4'); x.append(el('dt', 'text-white/75', a), el('dd', 'text-white font-medium text-right', b)); d.append(x); }); return d; };
    if (r.total) out.append(table(r.rows.map((x) => [x.label, won(x.amount)]), 'mt-5 pt-4 border-t border-white/15 space-y-2.5 text-sm'));
    if (r.shares.length > 1 && r.total) {
      out.append(el('p', 'text-sm text-amberSoft font-medium mt-5', '한 사람씩 나누면'));
      out.append(table(r.each.map((a, i) => [`${i + 1}번째 (${pct(r.shares[i], 1)})`, won(a)]), 'mt-2.5 space-y-2 text-sm'));
    }
    if (o.facts.filter(Boolean).length) { out.append(el('p', 'text-sm text-amberSoft font-medium mt-5', '이렇게 계산했습니다'), table(o.facts, 'mt-2.5 space-y-2 text-sm')); }
    const notes = el('ul', 'mt-5 pt-4 border-t border-white/15 space-y-1.5 text-[13px] text-white/75 leading-relaxed list-disc pl-4');
    o.notes.filter(Boolean).forEach((x) => notes.append(el('li', '', x))); out.append(notes);
    const law = R[TAB_LAW[t.id]]; out.append(el('p', 'mt-4 text-xs text-white/55 leading-relaxed', `근거: ${law.law}. ${law.checked.replace(/-/g, '.')} 확인`));
  }
  document.querySelectorAll('[data-tax-asof]').forEach((n) => { n.textContent = R.asOfLabel; });
  open(TABS[0]);
})();
