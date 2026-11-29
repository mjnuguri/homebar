// Home Bar🍸 — 재료 목록, 기본 레시피, 만들 수 있는지 판단 (화면과 분리된 순수 함수)
(function (root) {
"use strict";

// 재료 종류: key → [이름, 분류, 기본 용량(ml), 양을 ml로 관리할지]
const KINDS = {
  whisky: ["위스키", "spirit", 700, true], gin: ["진", "spirit", 700, true], rum: ["럼", "spirit", 700, true],
  tequila: ["데킬라", "spirit", 700, true], vodka: ["보드카", "spirit", 700, true], brandy: ["브랜디·코냑", "spirit", 700, true],
  soju: ["소주", "spirit", 360, true],
  triple_sec: ["트리플섹·쿠앵트로", "liqueur", 700, true], coffee_liqueur: ["커피 리큐어(깔루아)", "liqueur", 700, true],
  campari: ["캄파리", "liqueur", 700, true], aperol: ["아페롤", "liqueur", 700, true],
  sweet_vermouth: ["스위트 베르무트", "liqueur", 750, true], dry_vermouth: ["드라이 베르무트", "liqueur", 750, true],
  amaretto: ["아마레또", "liqueur", 700, true], peach_liqueur: ["피치 리큐어", "liqueur", 700, true],
  melon_liqueur: ["멜론 리큐어(미도리)", "liqueur", 700, true], jager: ["예거마이스터", "liqueur", 700, true],
  bitters: ["비터스(앙고스투라)", "liqueur", 200, false],
  beer: ["맥주", "beer", 500, true], prosecco: ["스파클링 와인", "beer", 750, true], wine: ["와인", "beer", 750, true],
  soda: ["탄산수", "mixer", 500, false], tonic: ["토닉워터", "mixer", 300, false], ginger_ale: ["진저에일", "mixer", 250, false],
  ginger_beer: ["진저비어", "mixer", 330, false], cola: ["콜라", "mixer", 500, false], sprite: ["사이다", "mixer", 500, false],
  energy: ["에너지드링크", "mixer", 250, false], orange_juice: ["오렌지주스", "mixer", 1000, false],
  cranberry: ["크랜베리주스", "mixer", 1000, false], grapefruit_juice: ["자몽주스", "mixer", 1000, false],
  milk: ["우유", "mixer", 1000, false], cream: ["생크림", "mixer", 500, false],
  syrup: ["심플시럽", "syrup", 500, false], sugar: ["설탕", "syrup", 1000, false], grenadine: ["그레나딘 시럽", "syrup", 500, false],
  lemon_juice: ["레몬즙", "syrup", 500, false], lime_juice: ["라임즙", "syrup", 500, false],
  lemon: ["레몬", "garnish", 0, false], lime: ["라임", "garnish", 0, false], orange: ["오렌지", "garnish", 0, false],
  mint: ["민트", "garnish", 0, false], olive: ["올리브", "garnish", 0, false], salt: ["소금", "garnish", 0, false],
};
const GROUPS = [["spirit", "증류주"], ["liqueur", "리큐어"], ["beer", "맥주·와인"], ["mixer", "탄산·주스"], ["syrup", "시럽·즙"], ["garnish", "가니쉬"]];
// 대신 쓸 수 있는 재료 (필요 → 대체 목록)
const SUBS = { lemon_juice: ["lemon"], lime_juice: ["lime", "lemon_juice", "lemon"], ginger_beer: ["ginger_ale"], syrup: ["sugar"], soda: ["sprite"], prosecco: ["wine"] };

// 레시피: ings [kind, ml(없으면 0), 메모, 선택(가니쉬 등)]
const R = (id, name, en, ings, method, glass, tags, pair) => ({ id, name, en, ings: ings.map(([k, ml, note, opt]) => ({ k, ml: ml || 0, note: note || "", opt: !!opt })), method, glass, tags, pair });
const RECIPES = [
  R("highball", "위스키 하이볼", "Highball", [["whisky", 45], ["soda", 135], ["lemon", 0, "레몬 슬라이스", true]], "얼음 가득 채운 잔에 위스키 → 탄산수를 벽을 타고 천천히. 한 번만 저어요.", "하이볼 잔", ["하이볼", "상큼", "가볍게"], ["족발", "치킨", "삼겹살", "회", "떡볶이"]),
  R("ginger_highball", "진저 하이볼", "Whisky Ginger", [["whisky", 45], ["ginger_ale", 120], ["lemon", 0, "레몬 웨지", true]], "얼음 잔에 위스키 → 진저에일. 가볍게 저어요.", "하이볼 잔", ["하이볼", "달콤", "가볍게"], ["족발", "치킨", "피자", "삼겹살"]),
  R("whisky_coke", "위스키 콕", "Whisky & Coke", [["whisky", 45], ["cola", 120], ["lemon", 0, "레몬", true]], "얼음 잔에 위스키 → 콜라.", "하이볼 잔", ["하이볼", "달콤"], ["피자", "치킨", "떡볶이"]),
  R("whisky_sour", "위스키 사워", "Whisky Sour", [["whisky", 60], ["lemon_juice", 30], ["syrup", 20]], "셰이커에 얼음과 함께 10초 세게 흔들어 얼음 잔에 걸러요.", "올드패션드 잔", ["상큼", "새콤달콤"], ["치킨", "족발", "디저트"]),
  R("old_fashioned", "올드 패션드", "Old Fashioned", [["whisky", 60], ["syrup", 7.5], ["bitters", 0, "2대시"], ["orange", 0, "오렌지 껍질", true]], "잔에 시럽·비터스 → 큰 얼음 → 위스키, 20초 저은 뒤 오렌지 껍질 향을 뿌려요.", "올드패션드 잔", ["독하게", "쌉쌀"], ["디저트", "치즈"]),
  R("manhattan", "맨해튼", "Manhattan", [["whisky", 60], ["sweet_vermouth", 30], ["bitters", 0, "2대시"]], "믹싱글라스에 얼음과 저어서 차가운 잔에 걸러요.", "칵테일 잔", ["독하게", "달콤쌉쌀"], ["치즈", "디저트"]),
  R("godfather", "갓파더", "Godfather", [["whisky", 35], ["amaretto", 35]], "얼음 잔에 붓고 저어요.", "올드패션드 잔", ["달콤", "독하게"], ["디저트"]),
  R("gin_tonic", "진토닉", "Gin & Tonic", [["gin", 45], ["tonic", 135], ["lime", 0, "라임 웨지", true]], "얼음 가득 잔에 진 → 토닉워터, 라임을 짜 넣어요.", "하이볼 잔", ["하이볼", "상큼", "쌉쌀", "가볍게"], ["회", "족발", "튀김", "과일"]),
  R("gin_rickey", "진 리키", "Gin Rickey", [["gin", 45], ["lime_juice", 15], ["soda", 120]], "얼음 잔에 진·라임즙 → 탄산수.", "하이볼 잔", ["하이볼", "상큼", "가볍게"], ["회", "튀김"]),
  R("gin_fizz", "진 피즈", "Gin Fizz", [["gin", 45], ["lemon_juice", 30], ["syrup", 15], ["soda", 60]], "진·레몬즙·시럽을 얼음과 흔들어 잔에 걸러 탄산수를 채워요.", "하이볼 잔", ["상큼", "새콤달콤"], ["회", "과일", "튀김"]),
  R("gimlet", "김렛", "Gimlet", [["gin", 60], ["lime_juice", 20], ["syrup", 15]], "얼음과 세게 흔들어 차가운 잔에 걸러요.", "칵테일 잔", ["상큼", "독하게"], ["회", "해산물"]),
  R("martini", "드라이 마티니", "Dry Martini", [["gin", 60], ["dry_vermouth", 10], ["olive", 0, "올리브", true]], "믹싱글라스에 얼음과 30초 저어 차가운 잔에 걸러요.", "칵테일 잔", ["독하게", "쌉쌀"], ["치즈", "해산물"]),
  R("negroni", "네그로니", "Negroni", [["gin", 30], ["campari", 30], ["sweet_vermouth", 30], ["orange", 0, "오렌지 껍질", true]], "얼음 잔에 같은 비율로 붓고 저어요.", "올드패션드 잔", ["쌉쌀", "독하게"], ["치즈", "피자"]),
  R("mojito", "모히토", "Mojito", [["rum", 45], ["lime_juice", 20], ["syrup", 15], ["mint", 0, "민트 8~10잎"], ["soda", 60]], "잔에 민트·라임즙·시럽을 살살 눌러 향을 내고, 얼음·럼 → 탄산수.", "하이볼 잔", ["하이볼", "상큼", "가볍게"], ["회", "과일", "튀김", "떡볶이"]),
  R("daiquiri", "다이키리", "Daiquiri", [["rum", 60], ["lime_juice", 25], ["syrup", 15]], "얼음과 세게 흔들어 차가운 잔에 걸러요.", "칵테일 잔", ["상큼", "새콤달콤"], ["해산물", "과일"]),
  R("cuba_libre", "쿠바 리브레", "Cuba Libre", [["rum", 45], ["cola", 120], ["lime_juice", 10]], "얼음 잔에 럼·라임즙 → 콜라.", "하이볼 잔", ["하이볼", "달콤", "가볍게"], ["피자", "치킨", "떡볶이"]),
  R("dark_stormy", "다크 앤 스토미", "Dark 'n' Stormy", [["rum", 60], ["ginger_beer", 100], ["lime_juice", 10]], "얼음 잔에 진저비어 → 라임즙 → 럼을 위에 띄워요.", "하이볼 잔", ["하이볼", "스파이시"], ["삼겹살", "족발", "치킨"]),
  R("margarita", "마가리타", "Margarita", [["tequila", 45], ["triple_sec", 20], ["lime_juice", 20], ["salt", 0, "잔 테두리 소금", true]], "얼음과 세게 흔들어 소금 두른 잔에 걸러요.", "칵테일 잔", ["상큼", "독하게"], ["타코", "치킨", "떡볶이"]),
  R("paloma", "팔로마", "Paloma", [["tequila", 45], ["grapefruit_juice", 60], ["lime_juice", 10], ["soda", 60], ["salt", 0, "소금 한 꼬집", true]], "얼음 잔에 데킬라·자몽주스·라임즙 → 탄산수.", "하이볼 잔", ["하이볼", "상큼", "쌉쌀"], ["회", "타코", "튀김"]),
  R("tequila_sunrise", "테킬라 선라이즈", "Tequila Sunrise", [["tequila", 45], ["orange_juice", 90], ["grenadine", 15]], "얼음 잔에 데킬라·오렌지주스 → 그레나딘을 천천히 가라앉혀요.", "하이볼 잔", ["달콤", "가볍게"], ["과일", "피자"]),
  R("moscow_mule", "모스코 뮬", "Moscow Mule", [["vodka", 45], ["ginger_beer", 120], ["lime_juice", 10]], "얼음 잔(동컵이면 더 좋아요)에 보드카·라임즙 → 진저비어.", "하이볼 잔·동컵", ["하이볼", "스파이시", "가볍게"], ["족발", "삼겹살", "치킨"]),
  R("screwdriver", "스크루드라이버", "Screwdriver", [["vodka", 45], ["orange_juice", 120]], "얼음 잔에 보드카 → 오렌지주스.", "하이볼 잔", ["달콤", "가볍게"], ["피자", "과일"]),
  R("cosmopolitan", "코스모폴리탄", "Cosmopolitan", [["vodka", 40], ["triple_sec", 15], ["cranberry", 30], ["lime_juice", 15]], "얼음과 흔들어 차가운 잔에 걸러요.", "칵테일 잔", ["새콤달콤"], ["디저트", "과일"]),
  R("black_russian", "블랙 러시안", "Black Russian", [["vodka", 50], ["coffee_liqueur", 20]], "얼음 잔에 붓고 저어요.", "올드패션드 잔", ["달콤", "독하게"], ["디저트"]),
  R("white_russian", "화이트 러시안", "White Russian", [["vodka", 50], ["coffee_liqueur", 20], ["cream", 30]], "얼음 잔에 보드카·커피 리큐어 → 생크림을 위에 띄워요.", "올드패션드 잔", ["달콤", "부드럽게"], ["디저트"]),
  R("kahlua_milk", "깔루아 밀크", "Kahlua Milk", [["coffee_liqueur", 45], ["milk", 120]], "얼음 잔에 커피 리큐어 → 우유.", "올드패션드 잔", ["달콤", "부드럽게", "가볍게"], ["디저트", "떡볶이"]),
  R("fuzzy_navel", "퍼지 네이블", "Fuzzy Navel", [["peach_liqueur", 45], ["orange_juice", 120]], "얼음 잔에 붓고 저어요.", "하이볼 잔", ["달콤", "가볍게"], ["과일", "디저트"]),
  R("midori_sour", "미도리 사워", "Midori Sour", [["melon_liqueur", 45], ["lemon_juice", 25], ["syrup", 10], ["soda", 30, "", true]], "얼음과 흔들어 잔에 걸러요. 탄산수를 조금 더해도 좋아요.", "올드패션드 잔", ["새콤달콤"], ["과일", "디저트"]),
  R("aperol_spritz", "아페롤 스프리츠", "Aperol Spritz", [["aperol", 60], ["prosecco", 90], ["soda", 30], ["orange", 0, "오렌지 슬라이스", true]], "얼음 가득 와인잔에 스파클링 와인 → 아페롤 → 탄산수.", "와인 잔", ["상큼", "쌉쌀", "가볍게"], ["피자", "치즈", "회"]),
  R("campari_soda", "캄파리 소다", "Campari Soda", [["campari", 45], ["soda", 120]], "얼음 잔에 캄파리 → 탄산수.", "하이볼 잔", ["쌉쌀", "가볍게"], ["피자", "치즈"]),
  R("jagerbomb", "예거밤", "Jägerbomb", [["jager", 30], ["energy", 120]], "잔에 에너지드링크를 붓고 샷잔의 예거를 떨어뜨려요.", "하이볼 잔 + 샷잔", ["달콤", "파티"], ["치킨", "피자"]),
  R("somaek", "소맥", "Somaek", [["soju", 50], ["beer", 150]], "맥주잔에 소주 → 맥주를 따라 섞어요. 비율은 3:7이 기본.", "맥주잔", ["가볍게", "파티"], ["삼겹살", "족발", "치킨", "회", "떡볶이"]),
  R("lemon_soju", "레몬 소주 하이볼", "Lemon Soju Highball", [["soju", 60], ["lemon_juice", 15], ["syrup", 10], ["soda", 120]], "얼음 잔에 소주·레몬즙·시럽 → 탄산수.", "하이볼 잔", ["하이볼", "상큼", "가볍게"], ["회", "삼겹살", "떡볶이", "족발"]),
  R("brandy_ginger", "브랜디 진저", "Brandy & Ginger", [["brandy", 45], ["ginger_ale", 120]], "얼음 잔에 브랜디 → 진저에일.", "하이볼 잔", ["하이볼", "달콤"], ["디저트", "치즈"]),
];
const MOODS = ["상큼", "달콤", "쌉쌀", "가볍게", "독하게", "하이볼"];
const FOODS = ["족발", "회", "떡볶이", "치킨", "피자", "삼겹살", "과일", "디저트", "치즈"];

// items: [{id, kind, remaining(ml)|null, ...}] — 보유 여부
const kindLabel = k => (KINDS[k] || [k])[0];
const isTracked = k => !!(KINDS[k] && KINDS[k][3]);
function inStock(items, k, needMl = 0) {
  const list = items.filter(i => i.kind === k && (isTracked(k) ? (Number(i.remaining) || 0) > 0 : i.have !== false));
  if (!list.length) return null;
  if (isTracked(k) && needMl) { const ok = list.filter(i => i.remaining >= needMl); return ok.length ? ok : null; }
  return list;
}
// 레시피 하나 판단: {ok, missing:[{k,label}], uses:[{k, ml, items, sub}]}
function check(recipe, items) {
  const missing = [], uses = [];
  for (const g of recipe.ings) {
    let list = inStock(items, g.k, g.ml), sub = null;
    if (!list) for (const s of SUBS[g.k] || []) { list = inStock(items, s, g.ml); if (list) { sub = s; break; } }
    if (list) uses.push({ ...g, items: list, sub });
    else if (!g.opt) missing.push({ k: g.k, label: kindLabel(g.k) });
  }
  return { ok: missing.length === 0, missing, uses };
}
// 추천 점수: 기분·안주 태그 일치
function score(recipe, mood, food) {
  let s = 0;
  if (mood && recipe.tags.includes(mood)) s += 2;
  if (food && recipe.pair.includes(food)) s += 3;
  return s;
}
const perMl = (price, volume) => price > 0 && volume > 0 ? price / volume : null;

const api = { KINDS, GROUPS, SUBS, RECIPES, MOODS, FOODS, kindLabel, isTracked, inStock, check, score, perMl };
if (typeof module !== "undefined" && module.exports) module.exports = api; else root.HB = api;
})(typeof window !== "undefined" ? window : globalThis);
