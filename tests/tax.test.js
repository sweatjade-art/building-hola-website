/* 세금 계산 시험: node tests/tax.test.js
 * 기대값은 법령 세율표의 "기본액 + 초과분" 방식과 손계산으로 따로 구한 값입니다. */
require('../assets/tax/tax-rules.js'); require('../assets/tax/tax-engine.js');
const T = globalThis.TaxEngine, R = globalThis.TAX_RULES, E = 1e8, M = 1e4;
let n = 0, bad = 0;
const eq = (name, got, want, tol = 0.5) => { n++; if (!(Math.abs(got - want) <= tol)) { bad++; console.log('✗', name, '계산', got, '기대', want); } };

// 1) 세율표: 경계에서 법령 표의 기본액과 같은가
const table = (name, br, pairs) => pairs.forEach(([x, y]) => eq(name + ' ' + x, T.progressive(x, br), y, 0.01));
table('소득세율', R.transfer.brackets, [[1400*M,84*M],[5000*M,624*M],[8800*M,1536*M],[1.5*E,3706*M],[3*E,9406*M],[5*E,17406*M],[10*E,38406*M],[1000*E,38406*M+990*E*.45]]);
table('상속증여', R.gift.brackets, [[1*E,1000*M],[5*E,9000*M],[10*E,2.4*E],[30*E,10.4*E],[1000*E,10.4*E+970*E*.5]]);
table('별도합산', R.property.landSeparate, [[2*E,40*M],[10*E,280*M],[700*E,280*M+690*E*.004]]);
table('종합합산', R.property.landGeneral, [[5000*M,10*M],[1*E,25*M]]);
table('주택재산세', R.property.house, [[6000*M,60000],[1.5*E,195000],[3*E,570000]]);
table('소방분', R.property.fire, [[600*M,2400],[1300*M,5900],[2600*M,13700],[3900*M,24100],[6400*M,49100]]);
table('종부 별도', R.comprehensive.separate.brackets, [[200*E,1*E],[400*E,2.2*E]]);
table('종부 종합', R.comprehensive.general.brackets, [[15*E,1500*M],[45*E,7500*M]]);
table('종부 2주택이하', R.comprehensive.house.upTo2, [[3*E,150*M],[6*E,360*M],[12*E,1140*M],[25*E,3090*M],[50*E,8090*M],[94*E,19970*M]]);
table('종부 3주택이상', R.comprehensive.house.from3, [[25*E,3740*M],[50*E,11240*M],[94*E,28840*M]]);

// 2) 취득세: 합계 세율과 금액
const rate = (o, w) => eq('취득 ' + JSON.stringify(o), T.acquisition({ price: 100*E, ...o }).rate * 100, w, 1e-9);
rate({kind:'buy'},4.6); rate({kind:'buy',corp:'city'},9.4); rate({kind:'buy',corp:'hq'},9.0); rate({kind:'buy',corp:'both'},13.8);
rate({kind:'build'},3.16); rate({kind:'build',corp:'city'},5.08); rate({kind:'build',corp:'hq'},7.56); rate({kind:'build',corp:'both'},9.48);
rate({kind:'gift'},4.0); rate({kind:'inherit'},3.16); rate({kind:'inheritFarm'},2.56); rate({kind:'inheritNoHome'},0.96); rate({kind:'buyFarm'},3.4); rate({kind:'remodel'},2.2);
rate({kind:'buyHouse'},3.5); rate({kind:'buyHouse',small:true},3.3); rate({kind:'buyHouse',houseTax:'heavy8'},9.0); rate({kind:'buyHouse',houseTax:'heavy12'},13.4); rate({kind:'buyHouse',houseTax:'heavy12',small:true},12.4);
rate({kind:'giftHouse'},4.0); rate({kind:'giftHouse',giftHeavy:true},13.4);
eq('집 6억', T.acquisitionRates({kind:'buyHouse',price:6*E}).main, .01, 1e-12);
eq('집 7억(1.67%)', T.acquisitionRates({kind:'buyHouse',price:7*E}).main, .0167, 1e-12);
eq('집 7.5억', T.acquisitionRates({kind:'buyHouse',price:7.5*E}).main, .02, 1e-12);
eq('집 9억', T.acquisitionRates({kind:'buyHouse',price:9*E}).main, .03, 1e-12);
eq('집 9억 1원', T.acquisitionRates({kind:'buyHouse',price:9*E+1}).main, .03, 1e-12);
eq('건물 50억', T.acquisition({kind:'buy',price:50*E}).total, 2.3*E);
eq('건물 1,000억', T.acquisition({kind:'buy',price:1000*E}).total, 46*E);
eq('건물 5,000억 3명', T.acquisition({kind:'buy',price:5000*E,shares:[.5,.3,.2]}).total, 230*E, 30);

// 3) 양도세
eq('건물 차익 10억 10년', T.transfer({kind:'building',price:30*E,cost:20*E,holdYears:10}).total, ((8*E-250*M-5*E)*.42+17406*M)*1.1, 20);
eq('건물 차익 500억 15년', T.transfer({kind:'building',price:1000*E,cost:500*E,holdYears:20}).total, ((350*E-250*M-10*E)*.45+38406*M)*1.1, 20);
eq('부부 반씩', T.transfer({kind:'building',price:30*E,cost:20*E,holdYears:10,shares:[.5,.5]}).total, 2*((4*E-250*M-3*E)*.4+9406*M)*1.1, 40);
eq('3년 미만 공제 없음', T.transfer({kind:'building',price:2*E,cost:1*E,holdYears:2}).longRate, 0);
eq('3년 6%', T.transfer({kind:'building',price:2*E,cost:1*E,holdYears:3}).longRate, .06, 1e-12);
eq('15년 30%', T.transfer({kind:'building',price:2*E,cost:1*E,holdYears:15}).longRate, .3, 1e-12);
eq('1년 미만 50%', T.transfer({kind:'building',price:12*E,cost:10*E,holdYears:0}).total, (2*E-250*M)*.5*1.1, 20);
eq('1~2년 큰 차익은 누진', T.transfer({kind:'building',price:60*E,cost:10*E,holdYears:1}).total, ((50*E-250*M-10*E)*.45+38406*M)*1.1, 20);
eq('비사업용 +10%p', T.transfer({kind:'nonBiz',price:20*E,cost:10*E,holdYears:10}).total, ((8*E-250*M)*.1+(3*E-250*M)*.42+17406*M)*1.1, 20);
eq('1주택 12억 비과세', T.transfer({kind:'home1',price:12*E,cost:5*E,holdYears:5,liveYears:5}).total, 0);
{ // 1주택 20억, 취득 10억, 보유 10·거주 10: 과세 차익 4억, 80% 공제, 2,500만원 공제
  const b = 4*E*.2-2500*M; eq('1주택 20억 10년', T.transfer({kind:'home1',price:20*E,cost:10*E,holdYears:10,liveYears:10}).total, (624*M+(b-5000*M)*.24)*1.1, 20); }
eq('1주택 30억 넘으면 250만', T.transfer({kind:'home1',price:30*E+1,cost:10*E,holdYears:10,liveYears:10}).basic, 250*M);
eq('1주택 거주 1년은 일반 공제', T.transfer({kind:'home1',price:20*E,cost:10*E,holdYears:10,liveYears:1}).longRate, .2, 1e-12);
eq('1주택 거주 2년', T.transfer({kind:'home1',price:20*E,cost:10*E,holdYears:3,liveYears:2}).longRate, .2, 1e-12);
eq('손해', T.transfer({kind:'building',price:9*E,cost:10*E,holdYears:5}).total, 0);

// 4) 재산세: 건물 20억(5층), 토지 60억 / 토지 과표 42억
{ const b=14*E,l=42*E, fire=(49100+(b-6400*M)*.0012)*2, bt=b*.0025, lt=280*M+(l-10*E)*.004;
  eq('빌딩 재산세', T.property({use:'building',building:20*E,land:60*E,fire:2}).total, bt+lt+(b+l)*.0014+(bt+lt)*.2+fire, 60); }
eq('집 재산세 10억', T.property({use:'house',house:10*E}).total, (57*M+3*E*.004)*1.2+6*E*.0014, 30);
eq('공장용지 100억', T.property({use:'factory',land:100*E,landType:'factory',city:false}).total, 70*E*.002*1.2, 20);

// 5) 종부세
eq('별도 80억', T.landCts({type:'separate',value:80*E}).total, 0);
eq('별도 180억', T.landCts({type:'separate',value:180*E}).total, (100*E*.005-100*E*.7*.004)*1.2, 20);
eq('별도 1,080억', T.landCts({type:'separate',value:1080*E}).total, (2.2*E+600*E*.007-1000*E*.7*.004)*1.2, 20);
eq('종합 25억', T.landCts({type:'general',value:25*E}).total, (1500*M+5*E*.02-20*E*.7*.005)*1.2, 20);
eq('별도 160억 반씩', T.landCts({type:'separate',value:160*E,shares:[.5,.5]}).total, 0);
eq('1주택 14억', T.houseCts({type:'one',value:14*E,lives:true}).total, 0);
{ const b=6*E*.7, pre=150*M+(b-3*E)*.007-b*.6*.004; eq('1주택 20억 거주', T.houseCts({type:'one',value:20*E,lives:true}).total, pre*1.2, 20);
  eq('1주택 20억 70세 15년', T.houseCts({type:'one',value:20*E,lives:true,age:70,liveYears:15,holdYears:15}).total, pre*.2*1.2, 20); }
{ const b=86*E*.7, pre=8090*M+(b-50*E)*.027-b*.6*.004; eq('공제 한도 800만', T.houseCts({type:'one',value:100*E,lives:true,age:70,liveYears:15}).total, (pre-800*M)*1.2, 20); }
eq('부부 18억 거주', T.houseCts({type:'couple',value:18*E,lives:true}).total, 0);
{ const v=30*E, b=(v-4*E)*.7, tax=r=>r, raw=1140*M+(b-12*E)*.02, paid=3*(10*E*.6*.004-63*M), den=v*.6*.004-63*M;
  eq('3주택 30억', T.houseCts({type:'from3',value:v,count:3}).total, (raw-paid*(b*.6*.004)/den)*1.2, 20); }
{ const v=10*E,b=v*.7, imp=v*.6*.004-63*M; eq('법인 1채 10억', T.houseCts({type:'corp2',value:v}).total, (b*.035-b*.6*.004)*1.2, 20); }

// 6) 증여·상속
eq('성년 자녀 10억', T.gift({value:10*E,relation:'adultChild'}).total, (9000*M+4.5*E*.3)*.97, 10);
eq('배우자 6억', T.gift({value:6*E,relation:'spouse'}).total, 0);
eq('자녀 둘 10억씩', T.gift({value:20*E,relation:'adultChild',shares:[.5,.5]}).total, 2*(9000*M+4.5*E*.3)*.97, 20);
eq('혼인 공제 1.5억', T.gift({value:1.5*E,relation:'adultChild',marriageBirth:true}).total, 0);
eq('손주 10억', T.gift({value:10*E,relation:'adultChild',skip:true}).total, (9000*M+4.5*E*.3)*1.3*.97, 10);
eq('미성년 손주 30억 40%', T.gift({value:30*E,relation:'minorChild',skip:true}).total, (2.4*E+(29.8*E-10*E)*.4)*1.4*.97, 10);
{ // 먼저 5.5억(세금 9,000만) 받고 이번에 10억
  const raw=2.4*E+(15*E-10*E)*.4; eq('10년 합산', T.gift({value:10*E,prior:5.5*E,relation:'adultChild'}).total, (raw-9000*M)*.97, 10); }
eq('증여 1,000억', T.gift({value:1000*E,relation:'adultChild'}).total, (10.4*E+(999.5*E-30*E)*.5)*.97, 10);
eq('상속 10억 배우자·자녀', T.inheritance({value:10*E,spouse:true,children:2,spouseGets:0}).total, 0);
eq('상속 30억 자녀만', T.inheritance({value:30*E,spouse:false,children:2}).total, (2.4*E+15*E*.4)*.97, 10);
{ // 35억, 배우자 20억 받음·자녀 2: 법정몫 15억 → 공제 15+5
  eq('상속 35억', T.inheritance({value:35*E,spouse:true,children:2,spouseGets:20*E}).total, (2.4*E+5*E*.4)*.97, 10); }
eq('배우자 한도 30억', T.inheritance({value:1000*E,spouse:true,children:1,spouseGets:500*E}).spouseDeduction, 30*E);
eq('배우자 혼자 12억', T.inheritance({value:12*E,spouse:true,children:0}).total, 0);
eq('금융 공제', T.inheritance({value:30*E,financial:15*E,spouse:false,children:1}).finDeduction, 2*E);
eq('금융 5천만', T.inheritance({value:30*E,financial:5000*M,spouse:false,children:1}).finDeduction, 2000*M);
eq('상속 1,000억 자녀', T.inheritance({value:1000*E,spouse:false,children:1}).total, (10.4*E+965*E*.5)*.97, 10);

// 7) 부가세·등기
eq('부가세 별도', T.vat({total:100*E,landValue:60*E,buildingValue:20*E}).total, 2.5*E);
{ const v=T.vat({total:100*E,included:true,landValue:60*E,buildingValue:20*E}); eq('부가세 포함 합', v.building+v.land+v.total, 100*E, 10); eq('비율', v.land/v.building, 3, 1e-9); }
eq('근저당 60억', T.mortgage({amount:60*E}).total, 1440*M);

console.log(bad ? `${n}개 중 ${bad}개 틀림` : `${n}개 모두 맞음`); process.exit(bad ? 1 : 0);
