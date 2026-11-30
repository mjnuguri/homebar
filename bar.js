// Home Bar🍸 — 재료 목록, 기본 레시피, 만들 수 있는지 판단 (화면과 분리된 순수 함수)
(function (root) {
"use strict";

// 재료 종류: key → [이름, 분류, 기본 용량(ml), 양을 ml로 관리할지]
const KINDS = {
  whisky: ["위스키", "spirit", 700, true], gin: ["진", "spirit", 700, true], rum: ["럼", "spirit", 700, true],
  tequila: ["데킬라", "spirit", 700, true], vodka: ["보드카", "spirit", 700, true], brandy: ["브랜디·코냑", "spirit", 700, true],
  soju: ["소주", "spirit", 360, true], korean_soju: ["증류식 소주(화요·안동소주)", "spirit", 375, true],
  baijiu: ["백주·고량주", "spirit", 500, true],
  triple_sec: ["트리플섹·쿠앵트로", "liqueur", 700, true], coffee_liqueur: ["커피 리큐어(깔루아)", "liqueur", 700, true],
  campari: ["캄파리", "liqueur", 700, true], aperol: ["아페롤", "liqueur", 700, true],
  sweet_vermouth: ["스위트 베르무트", "liqueur", 750, true], dry_vermouth: ["드라이 베르무트", "liqueur", 750, true],
  amaretto: ["아마레또", "liqueur", 700, true], peach_liqueur: ["피치 리큐어", "liqueur", 700, true],
  melon_liqueur: ["멜론 리큐어(미도리)", "liqueur", 700, true], jager: ["예거마이스터", "liqueur", 700, true],
  bitters: ["비터스(앙고스투라)", "liqueur", 200, false],
  irish_cream: ["아이리시 크림(베일리스)", "liqueur", 700, true], coconut_liqueur: ["코코넛 럼·리큐어(말리부)", "liqueur", 700, true],
  blue_curacao: ["블루 큐라소", "liqueur", 700, true], elderflower: ["엘더플라워 리큐어", "liqueur", 700, true],
  limoncello: ["리몬첼로", "liqueur", 500, true], umeshu: ["매실주·자두 리큐어", "liqueur", 720, true],
  trad: ["전통주·과실주", "liqueur", 375, true], other: ["기타 술", "liqueur", 700, true],
  beer: ["맥주", "beer", 500, true], makgeolli: ["막걸리", "beer", 750, true], sake: ["청주·사케", "beer", 500, true], prosecco: ["스파클링 와인", "beer", 750, true], wine: ["와인", "beer", 750, true],
  soda: ["탄산수", "mixer", 500, false], tonic: ["토닉워터", "mixer", 300, false], ginger_ale: ["진저에일", "mixer", 250, false],
  ginger_beer: ["진저비어", "mixer", 330, false], cola: ["콜라", "mixer", 500, false], sprite: ["사이다", "mixer", 500, false],
  energy: ["에너지드링크", "mixer", 250, false], orange_juice: ["오렌지주스", "mixer", 1000, false],
  cranberry: ["크랜베리주스", "mixer", 1000, false], grapefruit_juice: ["자몽주스", "mixer", 1000, false],
  milk: ["우유", "mixer", 1000, false], cream: ["생크림", "mixer", 500, false],
  pineapple_juice: ["파인애플주스", "mixer", 1000, false], tomato_juice: ["토마토주스", "mixer", 1000, false],
  coffee: ["콜드브루·에스프레소", "mixer", 500, false], yogurt_drink: ["요구르트(야쿠르트)", "mixer", 65, false],
  syrup: ["심플시럽", "syrup", 500, false], sugar: ["설탕", "syrup", 1000, false], grenadine: ["그레나딘 시럽", "syrup", 500, false],
  honey: ["꿀", "syrup", 500, false], yuzu: ["유자청", "syrup", 500, false],
  lemon_juice: ["레몬즙", "syrup", 500, false], lime_juice: ["라임즙", "syrup", 500, false],
  lemon: ["레몬", "garnish", 0, false], lime: ["라임", "garnish", 0, false], orange: ["오렌지", "garnish", 0, false],
  mint: ["민트", "garnish", 0, false], olive: ["올리브", "garnish", 0, false], salt: ["소금", "garnish", 0, false],
};
const GROUPS = [["spirit", "증류주"], ["liqueur", "리큐어"], ["beer", "맥주·와인"], ["mixer", "탄산·주스"], ["syrup", "시럽·즙"], ["garnish", "가니쉬"]];
// 대신 쓸 수 있는 재료 (필요 → 대체 목록)
const SUBS = { lemon_juice: ["lemon"], lime_juice: ["lime", "lemon_juice", "lemon"], ginger_beer: ["ginger_ale"], syrup: ["sugar", "honey"], honey: ["syrup"], prosecco: ["wine"], soju: ["korean_soju"] };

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
  // ---- 위스키 ----
  R("whisky_tonic", "위스키 토닉", "Whisky Tonic", [["whisky", 45], ["tonic", 135], ["lemon", 0, "레몬", true]], "얼음 잔에 위스키 → 토닉워터.", "하이볼 잔", ["하이볼", "쌉쌀", "가볍게"], ["회", "족발", "튀김"]),
  R("honey_lemon_highball", "허니 레몬 하이볼", "Honey Lemon Highball", [["whisky", 45], ["honey", 10], ["lemon_juice", 10], ["soda", 120]], "잔에 꿀·레몬즙을 위스키와 먼저 잘 섞어 녹인 뒤 얼음 → 탄산수.", "하이볼 잔", ["하이볼", "새콤달콤"], ["치킨", "족발", "떡볶이"]),
  R("yuzu_highball", "유자 하이볼", "Yuzu Highball", [["whisky", 45], ["yuzu", 15], ["soda", 135]], "잔에 위스키·유자청을 섞어 녹이고 얼음 → 탄산수.", "하이볼 잔", ["하이볼", "상큼", "달콤"], ["회", "삼겹살", "튀김", "족발"]),
  R("coffee_highball", "커피 하이볼", "Coffee Highball", [["whisky", 40], ["coffee", 30], ["soda", 100]], "얼음 잔에 위스키·콜드브루 → 탄산수를 천천히.", "하이볼 잔", ["하이볼", "쌉쌀"], ["디저트", "치즈"]),
  R("bourbon_lemonade", "위스키 레모네이드", "Whisky Lemonade", [["whisky", 45], ["lemon_juice", 20], ["syrup", 15], ["soda", 100]], "얼음 잔에 위스키·레몬즙·시럽을 젓고 탄산수.", "하이볼 잔", ["하이볼", "새콤달콤", "가볍게"], ["치킨", "피자", "떡볶이"]),
  R("irish_coffee", "아이리시 커피", "Irish Coffee", [["whisky", 40], ["coffee", 120, "뜨거운 커피"], ["sugar", 0, "설탕 1티스푼"], ["cream", 30, "살짝 휘핑"]], "데운 잔에 뜨거운 커피·설탕 → 위스키 → 크림을 스푼 뒤로 띄워요.", "머그·글라스", ["달콤", "부드럽게"], ["디저트"]),
  R("gold_rush", "골드 러시", "Gold Rush", [["whisky", 60], ["honey", 22], ["lemon_juice", 22]], "꿀을 같은 양의 따뜻한 물로 묽혀 쓰면 잘 섞여요. 얼음과 흔들어 큰 얼음 잔에.", "올드패션드 잔", ["새콤달콤", "독하게"], ["치킨", "디저트"]),
  R("mint_julep", "민트 줄렙", "Mint Julep", [["whisky", 60], ["syrup", 15], ["mint", 0, "민트 8잎"]], "잔에 민트·시럽을 살살 눌러 향을 내고 잘게 부순 얼음 가득 → 위스키, 저어요.", "올드패션드 잔", ["상큼", "독하게"], ["치킨", "족발"]),
  R("rob_roy", "롭 로이", "Rob Roy", [["whisky", 60, "스카치 추천"], ["sweet_vermouth", 25], ["bitters", 0, "2대시"]], "믹싱글라스에 얼음과 저어 차가운 잔에 걸러요.", "칵테일 잔", ["독하게", "달콤쌉쌀"], ["치즈", "디저트"]),
  R("boulevardier", "불바디에", "Boulevardier", [["whisky", 45], ["campari", 30], ["sweet_vermouth", 30]], "얼음과 저어 큰 얼음 잔에 걸러요. 네그로니의 위스키 버전.", "올드패션드 잔", ["쌉쌀", "독하게"], ["치즈", "피자"]),
  R("new_york_sour", "뉴욕 사워", "New York Sour", [["whisky", 60], ["lemon_juice", 30], ["syrup", 20], ["wine", 15, "레드 와인을 위에 띄워요"]], "위스키 사워를 만든 뒤 레드 와인을 스푼 뒤로 천천히 띄워요.", "올드패션드 잔", ["새콤달콤"], ["치즈", "디저트"]),
  // ---- 진 ----
  R("gin_ginger", "진 진저", "Gin Buck", [["gin", 45], ["ginger_ale", 120], ["lime", 0, "라임", true]], "얼음 잔에 진 → 진저에일.", "하이볼 잔", ["하이볼", "달콤", "가볍게"], ["치킨", "족발", "튀김"]),
  R("tom_collins", "톰 콜린스", "Tom Collins", [["gin", 45], ["lemon_juice", 30], ["syrup", 15], ["soda", 90]], "얼음 잔에 진·레몬즙·시럽을 젓고 탄산수를 채워요.", "콜린스 잔", ["하이볼", "상큼", "가볍게"], ["회", "튀김", "과일"]),
  R("southside", "사우스사이드", "Southside", [["gin", 60], ["lime_juice", 25], ["syrup", 15], ["mint", 0, "민트 6잎"]], "민트와 함께 얼음에 흔들어 차가운 잔에 걸러요.", "칵테일 잔", ["상큼", "독하게"], ["회", "해산물"]),
  R("bees_knees", "비스 니즈", "Bee's Knees", [["gin", 60], ["lemon_juice", 20], ["honey", 20]], "꿀은 물에 살짝 묽혀서. 얼음과 흔들어 걸러요.", "칵테일 잔", ["새콤달콤"], ["과일", "디저트"]),
  R("french75", "프렌치 75", "French 75", [["gin", 30], ["lemon_juice", 15], ["syrup", 15], ["prosecco", 60]], "진·레몬즙·시럽을 흔들어 샴페인 잔에 걸러 스파클링 와인을 채워요.", "샴페인 잔", ["상큼", "파티"], ["회", "해산물", "과일"]),
  R("white_lady", "화이트 레이디", "White Lady", [["gin", 40], ["triple_sec", 30], ["lemon_juice", 20]], "얼음과 세게 흔들어 차가운 잔에 걸러요.", "칵테일 잔", ["상큼", "독하게"], ["회", "디저트"]),
  R("elderflower_tonic", "엘더플라워 진토닉", "Elderflower G&T", [["gin", 40], ["elderflower", 15], ["tonic", 120], ["lime", 0, "라임", true]], "얼음 잔에 진·엘더플라워 → 토닉.", "와인 잔", ["하이볼", "상큼", "달콤"], ["회", "과일", "치즈"]),
  R("gin_grapefruit", "진 자몽 하이볼", "Gin & Grapefruit", [["gin", 40], ["grapefruit_juice", 60], ["soda", 80]], "얼음 잔에 진·자몽주스 → 탄산수.", "하이볼 잔", ["하이볼", "상큼", "쌉쌀"], ["회", "족발", "튀김"]),
  // ---- 럼 ----
  R("rum_ginger", "럼 진저", "Rum & Ginger", [["rum", 45], ["ginger_ale", 120], ["lime", 0, "라임", true]], "얼음 잔에 럼 → 진저에일.", "하이볼 잔", ["하이볼", "달콤", "가볍게"], ["치킨", "삼겹살"]),
  R("malibu_pineapple", "말리부 파인애플", "Malibu Pineapple", [["coconut_liqueur", 45], ["pineapple_juice", 120]], "얼음 잔에 붓고 저어요.", "하이볼 잔", ["달콤", "가볍게"], ["과일", "피자", "치킨"]),
  R("pina_colada", "피냐 콜라다 (간단)", "Piña Colada", [["rum", 45], ["coconut_liqueur", 30], ["pineapple_juice", 90], ["cream", 15, "", true]], "얼음과 함께 세게 흔들거나 블렌더에 갈아요.", "허리케인 잔", ["달콤", "부드럽게"], ["과일", "디저트"]),
  R("blue_hawaii", "블루 하와이 (간단)", "Blue Hawaii", [["rum", 30], ["blue_curacao", 15], ["pineapple_juice", 90], ["lemon_juice", 15]], "얼음과 흔들어 얼음 잔에 부어요.", "하이볼 잔", ["달콤", "파티"], ["과일", "치킨"]),
  R("rum_coke_lemon", "럼 레몬 소다", "Rum Lemon Soda", [["rum", 45], ["lemon_juice", 15], ["syrup", 10], ["soda", 120]], "얼음 잔에 럼·레몬즙·시럽 → 탄산수.", "하이볼 잔", ["하이볼", "상큼", "가볍게"], ["회", "튀김"]),
  // ---- 데킬라 ----
  R("tequila_tonic", "데킬라 토닉", "Tequila Tonic", [["tequila", 45], ["tonic", 135], ["lime", 0, "라임", true]], "얼음 잔에 데킬라 → 토닉, 라임을 짜 넣어요.", "하이볼 잔", ["하이볼", "쌉쌀", "가볍게"], ["타코", "회", "튀김"]),
  R("matador", "마타도르", "Matador", [["tequila", 45], ["pineapple_juice", 90], ["lime_juice", 15]], "얼음과 흔들어 얼음 잔에.", "올드패션드 잔", ["상큼", "달콤"], ["타코", "치킨", "과일"]),
  R("blue_margarita", "블루 마가리타", "Blue Margarita", [["tequila", 45], ["blue_curacao", 20], ["lime_juice", 20], ["salt", 0, "잔 테두리 소금", true]], "얼음과 흔들어 소금 두른 잔에.", "칵테일 잔", ["상큼", "파티"], ["타코", "치킨"]),
  R("tequila_ginger", "데킬라 진저", "Tequila Mule", [["tequila", 45], ["ginger_beer", 120], ["lime_juice", 10]], "얼음 잔에 데킬라·라임즙 → 진저비어.", "하이볼 잔", ["하이볼", "스파이시"], ["타코", "삼겹살"]),
  // ---- 보드카 ----
  R("vodka_tonic", "보드카 토닉", "Vodka Tonic", [["vodka", 45], ["tonic", 135], ["lime", 0, "라임", true]], "얼음 잔에 보드카 → 토닉.", "하이볼 잔", ["하이볼", "쌉쌀", "가볍게"], ["회", "튀김"]),
  R("vodka_sprite", "보드카 사이다", "Vodka Sprite", [["vodka", 45], ["sprite", 120], ["lemon", 0, "레몬", true]], "얼음 잔에 보드카 → 사이다.", "하이볼 잔", ["달콤", "가볍게"], ["떡볶이", "치킨", "피자"]),
  R("sea_breeze", "시 브리즈", "Sea Breeze", [["vodka", 40], ["cranberry", 90], ["grapefruit_juice", 30]], "얼음 잔에 붓고 저어요.", "하이볼 잔", ["새콤달콤", "가볍게"], ["회", "과일"]),
  R("cape_codder", "케이프 코더", "Cape Codder", [["vodka", 45], ["cranberry", 120], ["lime", 0, "라임", true]], "얼음 잔에 보드카 → 크랜베리주스.", "하이볼 잔", ["새콤달콤", "가볍게"], ["피자", "과일"]),
  R("greyhound", "그레이하운드", "Greyhound", [["vodka", 45], ["grapefruit_juice", 120]], "얼음 잔에 보드카 → 자몽주스. 잔에 소금을 두르면 솔티 독.", "하이볼 잔", ["상큼", "쌉쌀", "가볍게"], ["회", "족발", "튀김"]),
  R("sex_on_beach", "섹스 온 더 비치", "Sex on the Beach", [["vodka", 40], ["peach_liqueur", 20], ["orange_juice", 40], ["cranberry", 40]], "얼음 잔에 모두 붓고 저어요.", "하이볼 잔", ["달콤", "파티"], ["과일", "피자"]),
  R("bloody_mary", "블러디 메리", "Bloody Mary", [["vodka", 45], ["tomato_juice", 90], ["lemon_juice", 15], ["salt", 0, "소금·후추·핫소스 조금", true]], "얼음 잔에 붓고 롤링(두 잔을 오가며 따르기)하거나 저어요.", "하이볼 잔", ["짭짤", "해장"], ["해산물", "회"]),
  R("lemon_drop", "레몬 드롭", "Lemon Drop", [["vodka", 45], ["triple_sec", 15], ["lemon_juice", 20], ["syrup", 10]], "얼음과 흔들어 설탕 두른 잔에 걸러요.", "칵테일 잔", ["새콤달콤"], ["디저트", "과일"]),
  R("espresso_martini", "에스프레소 마티니", "Espresso Martini", [["vodka", 50], ["coffee_liqueur", 20], ["coffee", 30], ["syrup", 10, "", true]], "얼음과 아주 세게 흔들어 거품이 나게 차가운 잔에 걸러요.", "칵테일 잔", ["쌉쌀", "달콤"], ["디저트"]),
  R("blue_lagoon", "블루 라군", "Blue Lagoon", [["vodka", 45], ["blue_curacao", 15], ["sprite", 120]], "얼음 잔에 보드카·블루 큐라소 → 사이다.", "하이볼 잔", ["달콤", "파티"], ["치킨", "피자"]),
  R("vodka_yogurt", "요구르트 보드카", "Vodka Yogurt", [["vodka", 40], ["yogurt_drink", 65, "1병"], ["sprite", 80]], "얼음 잔에 모두 붓고 저어요.", "하이볼 잔", ["달콤", "가볍게"], ["떡볶이", "치킨"]),
  // ---- 리큐어 ----
  R("baileys_milk", "베일리스 밀크", "Baileys Milk", [["irish_cream", 45], ["milk", 90]], "얼음 잔에 붓고 저어요.", "올드패션드 잔", ["달콤", "부드럽게", "가볍게"], ["디저트"]),
  R("b52", "B-52", "B-52", [["coffee_liqueur", 20], ["irish_cream", 20], ["triple_sec", 20]], "샷잔에 커피 리큐어 → 베일리스 → 트리플섹 순서로 스푼 뒤로 층을 쌓아요.", "샷잔", ["달콤", "독하게", "파티"], ["디저트"]),
  R("amaretto_sour", "아마레또 사워", "Amaretto Sour", [["amaretto", 45], ["lemon_juice", 25], ["syrup", 10]], "얼음과 흔들어 얼음 잔에.", "올드패션드 잔", ["새콤달콤"], ["디저트", "치즈"]),
  R("campari_orange", "캄파리 오렌지", "Campari Orange", [["campari", 45], ["orange_juice", 120]], "얼음 잔에 캄파리 → 오렌지주스.", "하이볼 잔", ["쌉쌀", "달콤", "가볍게"], ["피자", "치즈"]),
  R("americano_cocktail", "아메리카노 (칵테일)", "Americano", [["campari", 30], ["sweet_vermouth", 30], ["soda", 60], ["orange", 0, "오렌지", true]], "얼음 잔에 캄파리·베르무트 → 탄산수.", "올드패션드 잔", ["쌉쌀", "가볍게"], ["피자", "치즈"]),
  R("hugo_spritz", "휴고 스프리츠", "Hugo Spritz", [["elderflower", 20], ["prosecco", 90], ["soda", 30], ["mint", 0, "민트", true], ["lime", 0, "라임", true]], "얼음 와인잔에 엘더플라워 → 스파클링 와인 → 탄산수.", "와인 잔", ["상큼", "달콤", "가볍게"], ["과일", "치즈", "회"]),
  R("limoncello_spritz", "리몬첼로 스프리츠", "Limoncello Spritz", [["limoncello", 45], ["prosecco", 90], ["soda", 30]], "얼음 와인잔에 리몬첼로 → 스파클링 와인 → 탄산수.", "와인 잔", ["상큼", "달콤"], ["회", "해산물", "과일"]),
  R("umeshu_soda", "매실 하이볼", "Umeshu Soda", [["umeshu", 60], ["soda", 120]], "얼음 잔에 매실주 → 탄산수.", "하이볼 잔", ["하이볼", "달콤", "가볍게"], ["회", "삼겹살", "족발", "튀김"]),
  R("umeshu_tonic", "매실 토닉", "Umeshu Tonic", [["umeshu", 60], ["tonic", 90]], "얼음 잔에 매실주 → 토닉.", "하이볼 잔", ["하이볼", "달콤쌉쌀"], ["회", "족발"]),
  R("peach_crush", "피치 크러쉬", "Peach Crush", [["peach_liqueur", 45], ["cranberry", 90]], "얼음 잔에 붓고 저어요.", "하이볼 잔", ["달콤", "가볍게"], ["과일", "떡볶이", "피자"]),
  R("melon_soda", "멜론 소다", "Midori Soda", [["melon_liqueur", 40], ["sprite", 120]], "얼음 잔에 미도리 → 사이다.", "하이볼 잔", ["달콤", "가볍게"], ["과일", "치킨"]),
  R("jager_ginger", "예거 진저", "Jäger Ginger", [["jager", 40], ["ginger_ale", 120], ["lime", 0, "라임", true]], "얼음 잔에 예거 → 진저에일.", "하이볼 잔", ["하이볼", "달콤쌉쌀"], ["치킨", "삼겹살"]),
  R("kahlua_coke", "깔루아 콕", "Kahlua & Coke", [["coffee_liqueur", 40], ["cola", 120]], "얼음 잔에 커피 리큐어 → 콜라.", "하이볼 잔", ["달콤"], ["피자", "디저트"]),
  // ---- 소주·막걸리 ----
  R("grapefruit_soju", "자몽 소주", "Grapefruit Soju", [["soju", 60], ["grapefruit_juice", 60], ["soda", 60]], "얼음 잔에 소주·자몽주스 → 탄산수.", "하이볼 잔", ["하이볼", "상큼", "가볍게"], ["삼겹살", "회", "족발", "떡볶이"]),
  R("soju_tonic", "쏘토닉", "Soju Tonic", [["soju", 60], ["tonic", 120], ["lemon", 0, "레몬", true]], "얼음 잔에 소주 → 토닉워터, 레몬을 짜 넣어요.", "하이볼 잔", ["하이볼", "쌉쌀", "가볍게"], ["삼겹살", "회", "족발"]),
  R("yogurt_soju", "요구르트 소주", "Yakult Soju", [["soju", 60], ["yogurt_drink", 65, "1병"], ["sprite", 60]], "얼음 잔에 모두 붓고 저어요.", "하이볼 잔", ["달콤", "가볍게"], ["떡볶이", "치킨", "삼겹살"]),
  R("yuzu_soju", "유자 소주 하이볼", "Yuzu Soju Highball", [["soju", 60], ["yuzu", 15], ["soda", 120]], "잔에 소주·유자청을 섞어 녹이고 얼음 → 탄산수.", "하이볼 잔", ["하이볼", "상큼", "달콤"], ["삼겹살", "회", "튀김"]),
  R("ginger_soju", "진저 소주", "Soju Ginger", [["soju", 60], ["ginger_ale", 120]], "얼음 잔에 소주 → 진저에일.", "하이볼 잔", ["하이볼", "달콤", "가볍게"], ["삼겹살", "족발", "치킨"]),
  R("makgeolli_sprite", "막사 (막걸리 사이다)", "Makgeolli & Sprite", [["makgeolli", 160], ["sprite", 80]], "막걸리를 살살 흔들어 잔에 따르고 사이다를 2:1로.", "사발·잔", ["달콤", "가볍게"], ["전", "떡볶이", "족발"]),
  R("makgeolli_yogurt", "요구르트 막걸리", "Makgeolli Yakult", [["makgeolli", 150], ["yogurt_drink", 65, "1병"]], "차갑게 잘 섞어요.", "사발·잔", ["달콤", "부드럽게"], ["전", "떡볶이"]),
  // ---- 맥주·와인·브랜디 ----
  R("shandy", "섄디", "Shandy", [["beer", 150], ["sprite", 150]], "차가운 잔에 맥주 → 사이다를 1:1로.", "맥주잔", ["달콤", "가볍게"], ["치킨", "피자", "튀김"]),
  R("red_eye", "레드 아이", "Red Eye", [["beer", 180], ["tomato_juice", 90]], "잔에 토마토주스 → 맥주.", "맥주잔", ["짭짤", "해장"], ["튀김", "해산물"]),
  R("beer_lemon", "레몬 비어", "Lemon Beer", [["beer", 250], ["lemon_juice", 15], ["syrup", 10]], "잔에 레몬즙·시럽 → 맥주를 천천히.", "맥주잔", ["상큼", "가볍게"], ["치킨", "튀김", "회"]),
  R("sangria", "간단 상그리아", "Easy Sangria", [["wine", 120], ["orange_juice", 30], ["triple_sec", 15, "", true], ["sprite", 60], ["orange", 0, "과일 조각", true]], "잔에 와인·오렌지주스·트리플섹을 섞고 얼음 → 사이다.", "와인 잔", ["달콤", "파티"], ["피자", "치즈", "과일"]),
  R("spritzer", "와인 스프리처", "Wine Spritzer", [["wine", 90], ["soda", 60]], "얼음 와인잔에 와인 → 탄산수.", "와인 잔", ["상큼", "가볍게"], ["치즈", "회", "과일"]),
  R("kalimotxo", "칼리모초", "Kalimotxo", [["wine", 90], ["cola", 90]], "얼음 잔에 레드 와인 → 콜라 1:1.", "하이볼 잔", ["달콤", "가볍게"], ["피자", "치킨", "삼겹살"]),
  R("hwayo_tonic", "증류식 소주 토닉", "Korean Soju Tonic", [["korean_soju", 45], ["tonic", 120], ["lemon", 0, "레몬", true]], "얼음 잔에 화요·안동소주 → 토닉, 레몬을 짜 넣어요. 도수가 높으니 45ml만.", "하이볼 잔", ["하이볼", "쌉쌀", "깔끔"], ["회", "삼겹살", "족발", "전"]),
  R("hwayo_highball", "증류식 소주 하이볼", "Korean Soju Highball", [["korean_soju", 45], ["soda", 135], ["lemon_juice", 10, "", true]], "얼음 잔에 증류식 소주 → 탄산수. 레몬즙을 살짝 더해도 좋아요.", "하이볼 잔", ["하이볼", "깔끔", "가볍게"], ["회", "삼겹살", "족발", "전"]),
  R("baijiu_highball", "고량주 하이볼", "Baijiu Highball", [["baijiu", 30], ["sprite", 150], ["lemon", 0, "레몬", true]], "얼음 잔에 고량주 → 사이다. 향이 강해서 30ml만.", "하이볼 잔", ["하이볼", "달콤"], ["중식", "튀김", "삼겹살"]),
  R("plum_soda", "자두·매실 하이볼", "Plum Highball", [["umeshu", 50], ["soda", 120], ["lemon_juice", 5, "", true]], "얼음 잔에 리큐어 → 탄산수.", "하이볼 잔", ["하이볼", "달콤", "가볍게"], ["회", "삼겹살", "과일"]),
  R("sake_tonic", "사케 토닉", "Sake Tonic", [["sake", 90], ["tonic", 90], ["lemon", 0, "레몬", true]], "얼음 잔에 청주 → 토닉 1:1.", "하이볼 잔", ["하이볼", "깔끔", "가볍게"], ["회", "해산물", "전"]),
  R("elderflower_highball", "생제르망 하이볼", "St-Germain Highball", [["elderflower", 30], ["whisky", 30], ["soda", 120]], "얼음 잔에 위스키·엘더플라워 → 탄산수. 꽃향 하이볼.", "하이볼 잔", ["하이볼", "달콤", "상큼"], ["회", "치즈", "과일"]),
  R("elderflower_soda", "생제르망 스프리처", "Elderflower Spritzer", [["elderflower", 30], ["wine", 90, "화이트 와인"], ["soda", 60]], "얼음 와인잔에 화이트 와인·엘더플라워 → 탄산수.", "와인 잔", ["상큼", "달콤", "가볍게"], ["회", "치즈", "과일"]),
  R("peated_highball", "피트 하이볼", "Smoky Highball", [["whisky", 40, "라프로익 같은 피트 위스키"], ["soda", 140], ["lemon", 0, "레몬 껍질", true]], "얼음 잔에 피트 위스키 → 탄산수를 넉넉히. 레몬 껍질 향을 뿌려요.", "하이볼 잔", ["하이볼", "스모키"], ["삼겹살", "족발", "치즈", "훈제"]),
  R("sidecar", "사이드카", "Sidecar", [["brandy", 50], ["triple_sec", 20], ["lemon_juice", 20]], "얼음과 흔들어 설탕 두른 잔에 걸러요.", "칵테일 잔", ["새콤달콤", "독하게"], ["디저트", "치즈"]),
  R("brandy_tonic", "브랜디 토닉", "Brandy Tonic", [["brandy", 45], ["tonic", 135]], "얼음 잔에 브랜디 → 토닉.", "하이볼 잔", ["하이볼", "쌉쌀"], ["치즈", "족발"]),
];
const MOODS = ["하이볼", "상큼", "달콤", "쌉쌀", "가볍게", "독하게", "부드럽게", "파티", "해장"];
const FOODS = ["족발", "회", "떡볶이", "치킨", "피자", "삼겹살", "튀김", "전", "중식", "타코", "해산물", "과일", "디저트", "치즈"];
// 위시리스트 재료를 사면 새로 만들 수 있게 되는 레시피
function unlocks(kind, items) {
  const fake = [...items, { kind, remaining: 9999, have: true }];
  return RECIPES.filter(r => !check(r, items).ok && check(r, fake).ok);
}
// 무엇을 사면 레시피가 가장 많이 열리는지
function bestBuys(items, n = 6) {
  const count = {};
  for (const r of RECIPES) { const c = check(r, items); if (c.missing.length === 1) { const k = c.missing[0].k; count[k] = (count[k] || 0) + 1; } }
  return Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, c]) => ({ k, label: kindLabel(k), count: c }));
}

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
// Home & Living 냉장고 재료 이름 → 홈바 재료 종류 (Home Bar·Life Hub가 함께 써요)
const FRIDGE_KIND = [
  [/레몬\s*즙/, "lemon_juice"], [/라임\s*즙/, "lime_juice"], [/레몬/, "lemon"], [/라임/, "lime"],
  [/오렌지\s*(주스|쥬스)/, "orange_juice"], [/자몽\s*(주스|쥬스)/, "grapefruit_juice"], [/크랜베리/, "cranberry"], [/파인애플\s*(주스|쥬스)/, "pineapple_juice"], [/토마토\s*(주스|쥬스)/, "tomato_juice"],
  [/오렌지/, "orange"], [/민트/, "mint"], [/올리브/, "olive"],
  [/탄산수|트레비|페리에|씨그램|스파클링\s*워터/, "soda"], [/토닉/, "tonic"], [/진저\s*에일/, "ginger_ale"], [/진저\s*비어/, "ginger_beer"],
  [/콜라|코카|펩시/, "cola"], [/사이다|스프라이트|칠성/, "sprite"], [/에너지\s*드링크|레드불|핫식스|몬스터/, "energy"],
  [/생크림|휘핑/, "cream"], [/우유/, "milk"], [/요구르트|야쿠르트/, "yogurt_drink"], [/콜드\s*브루|에스프레소/, "coffee"],
  [/꿀/, "honey"], [/유자청/, "yuzu"], [/설탕/, "sugar"], [/소금/, "salt"],
  [/막걸리/, "makgeolli"], [/맥주|카스|테라|켈리|하이네켄|칭따오|아사히|버드와이저/, "beer"], [/소주|참이슬|처음처럼|진로/, "soju"], [/와인/, "wine"],
];
const fridgeKind = name => { for (const [re, k] of FRIDGE_KIND) if (re.test(String(name || ""))) return k; return null; };
// 냉장고 재료를 홈바 재고 형태로 (칵테일 판단용 가상 재고)
const fridgeAsItems = list => (list || []).map(f => { const k = fridgeKind(f.name); if (!k || !KINDS[k]) return null; const vol = (KINDS[k][2] || 500) * Math.max(1, Math.round(Number(f.qty) || 1)); return { id: "fridge:" + f.id, kind: k, name: "🧊 " + f.name, volume: vol, remaining: vol, have: true, fridge: true }; }).filter(Boolean);
const perMl = (price, volume) => price > 0 && volume > 0 ? price / volume : null;

const api = { KINDS, GROUPS, SUBS, RECIPES, MOODS, FOODS, kindLabel, isTracked, inStock, check, score, perMl, unlocks, bestBuys, fridgeKind, fridgeAsItems };
if (typeof module !== "undefined" && module.exports) module.exports = api; else root.HB = api;
})(typeof window !== "undefined" ? window : globalThis);
