(() => {
"use strict";
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const won = n => (Math.round(n) || 0).toLocaleString("ko-KR") + "원";
const pad = n => String(n).padStart(2, "0");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const parseAmt = s => Number(String(s).replace(/[^\d]/g, "")) || 0;
const fmtAmt = s => { const n = parseAmt(s); return n ? n.toLocaleString("ko-KR") : ""; };
function toast(t){ const el = document.createElement("div"); el.className = "toast"; el.textContent = t; document.body.appendChild(el); setTimeout(() => el.remove(), 2400); }
const { KINDS, GROUPS, RECIPES, MOODS, FOODS, kindLabel, isTracked, check, score, perMl, unlocks, bestBuys, fridgeKind } = window.HB;
const SHOT = 45;

// ---------- 저장 (Supabase 한 줄 + 기기 캐시) ----------
const CFG = window.MONEYBOOK_CONFIG || {};
const sb = (CFG.supabaseUrl && CFG.supabaseAnonKey && window.supabase) ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseAnonKey, { auth: { persistSession: true, autoRefreshToken: true } }) : null;
const LS = { get(k, d){ try { const v = localStorage.getItem("hb:" + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }, set(k, v){ try { localStorage.setItem("hb:" + k, JSON.stringify(v)); } catch (e) {} } };
const blank = () => ({ items: [], history: [], wishlist: [], money: { enabled: true, cat: "food", method: "" } });
const S = { fridge: LS.get("fridge", []), useFridge: LS.get("useFridge", true), view: "inv", data: LS.get("data", null) || blank(), user: null, local: LS.get("local", false), pending: LS.get("pending", false), status: "", mood: null, food: null, onlyMake: true, q: "", pick: {}, ai: { text: "", busy: false, q: "" }, money: null };
let saveTimer = null, channel = null;
function persist(){ LS.set("data", S.data); LS.set("pending", S.pending); }
function save(){ S.pending = true; persist(); paintSync(); clearTimeout(saveTimer); saveTimer = setTimeout(flush, 500); }
async function flush(){
  if (!sb || !S.user || !navigator.onLine || !S.pending) { paintSync(); return; }
  const snap = JSON.stringify(S.data);
  const { error } = await sb.from("homebar").upsert({ user_id: S.user.id, data: JSON.parse(snap) });
  if (error) { S.status = "error"; S.err = error.message; }
  else { if (JSON.stringify(S.data) === snap) S.pending = false; S.status = "ok"; }
  persist(); paintSync();
}
async function pull(){
  if (!sb || !S.user || !navigator.onLine) return;
  const { data, error } = await sb.from("homebar").select("data").maybeSingle();
  if (error) { S.status = "error"; S.err = /relation|does not exist|schema cache/i.test(error.message) ? "서버에 homebar 테이블이 아직 없어요 (설정 참고)" : error.message; paintSync(); return; }
  if (data && !S.pending) { S.data = Object.assign(blank(), data.data); if (migrate()) save(); persist(); render(); }
  else if (!data || S.pending) { S.pending = true; flush(); }
  S.status = "ok"; paintSync();
}
function paintSync(){
  const el = $("#sync"); if (!el) return;
  const [cls, t] = !sb || S.local ? ["", "이 기기에만 저장"] : !navigator.onLine ? ["pending", "오프라인"] : S.status === "error" ? ["off", "동기화 오류"] : S.pending ? ["pending", "저장 중…"] : ["ok", "동기화됨"];
  el.innerHTML = `<span class="syncdot ${cls}"></span>`; el.append(t); el.title = S.err || "";
}
function onLogin(user){
  if (S.user && S.user.id === user.id) return;
  if (LS.get("owner", null) && LS.get("owner", null) !== user.id) { S.data = blank(); S.pending = false; }
  S.user = user; S.local = false; LS.set("owner", user.id); LS.set("local", false);
  if (channel) sb.removeChannel(channel);
  channel = sb.channel("hb-" + user.id).on("postgres_changes", { event: "*", schema: "public", table: "homebar", filter: "user_id=eq." + user.id }, p => { if (p.new && p.new.data && !S.pending) { S.data = Object.assign(blank(), p.new.data); persist(); softRender(); } }).subscribe();
  render(); pull(); loadMoney(); loadFridge();
}
// Money📖 가계부 설정 (카드·카테고리 이름)
async function loadMoney(){
  if (!sb || !S.user) return;
  const { data } = await sb.from("settings").select("data").maybeSingle();
  if (data && data.data) S.money = { cards: (data.data.cards || []).map(c => c.name), cats: (data.data.cats || []).filter(c => c.group !== "save") };
}
async function addMoneyExpense(item, p){
  if (!sb || !S.user) return false;
  const { error } = await sb.from("transactions").insert({ id: uid(), user_id: S.user.id, d: p.date, type: "out", cat: S.data.money.cat || "food", amt: p.price, memo: `🍸 ${item.name}`.slice(0, 60), method: S.data.money.method || "", fixed_id: null, sample: false, deleted: false });
  if (error) { toast("가계부에 넣지 못했어요: " + error.message); return false; }
  return true;
}

// ---------- 화면 ----------
const TABS = [["inv", "🍾", "재고"], ["rec", "✨", "추천"], ["book", "📖", "레시피"], ["wish", "⭐", "위시"], ["price", "💰", "가격"]];
function renderTabs(){ $("#tabbar").innerHTML = TABS.map(([k, i, l]) => `<button data-view="${k}" aria-current="${S.view === k}"><span>${i}</span><span>${l}</span></button>`).join(""); }
const items = () => S.data.items;

// ---------- Home & Living 냉장고 연동 (읽기 전용) ----------
// 냉장고(living_ingredients)에 있는 레몬·탄산수·우유·맥주 등을 홈바 재료로 '빌려' 칵테일 판단에 함께 써요.
// 홈바 데이터에는 저장하지 않아서 두 앱이 꼬이지 않아요. 냉장고 재료를 쓰고 '만들었어요'를 눌러도 냉장고 수량은 그대로예요.
const fridgeItems = () => S.useFridge ? window.HB.fridgeAsItems(S.fridge) : [];
const stock = () => [...S.data.items, ...fridgeItems()]; // 칵테일 판단용 (홈바 + 냉장고)
async function loadFridge(){
  if (!sb || !S.user) return;
  const { data, error } = await sb.from("living_ingredients").select("id,name,qty,unit,storage,expires_on");
  if (error) return; // Home & Living을 안 쓰면 조용히 넘어가요
  const t = today();
  S.fridge = (data || []).filter(f => (Number(f.qty) || 0) > 0 && (!f.expires_on || f.expires_on >= t));
  LS.set("fridge", S.fridge); softRender();
}
// 냉장고 음식 → 안주 태그 (레시피의 pair와 맞춰요)
const FRIDGE_FOOD = [
  [/치즈|브리|까망베르|모짜렐라/, "치즈"], [/사과|딸기|포도|귤|복숭아|키위|바나나|망고|수박|참외|블루베리|자두|체리|파인애플$/, "과일"],
  [/연어|광어|참치회|회$/, "회"], [/새우|오징어(?!채)|조개|굴|문어|홍합|게/, "해산물"], [/삼겹살|목살|돼지/, "삼겹살"], [/치킨|닭/, "치킨"],
  [/피자/, "피자"], [/떡볶이|떡/, "떡볶이"], [/족발|보쌈/, "족발"], [/튀김|감자튀김|너겟/, "튀김"], [/전$|부침|동그랑땡/, "전"], [/또띠아|타코|나초/, "타코"],
  [/케이크|초콜릿|아이스크림|쿠키|마카롱/, "디저트"], [/만두|딤섬|짜장|탕수육/, "중식"],
];
const SNACK = /소시지|햄|견과|아몬드|호두|땅콩|육포|크래커|감자칩|과자|오징어채|쥐포|먹태|노가리|프레첼|팝콘|올리브/;
function fridgeFoods(){
  const tags = {}, snacks = [];
  for (const f of S.fridge) { for (const [re, tag] of FRIDGE_FOOD) if (re.test(f.name)) { (tags[tag] = tags[tag] || []).push(f.name); break; } if (SNACK.test(f.name)) snacks.push(f.name); }
  return { tags, snacks: [...new Set(snacks)] };
}
const bottleLevel = it => isTracked(it.kind) ? Math.max(0, Math.min(1, (Number(it.remaining) || 0) / (Number(it.volume) || 1))) : null;

function viewInv(){
  const its = items();
  if (!its.length) return `<h1>내 홈바</h1><p class="lead">가지고 있는 술과 재료를 등록하면, 지금 만들 수 있는 칵테일을 찾아줘요.</p>
    <section class="sheet empty"><strong>아직 등록한 술이 없어요</strong><p class="note" style="margin:6px 0 16px">오른쪽 아래 + 를 눌러 첫 병을 등록해 보세요.<br>라벨 사진을 찍으면 AI가 이름·용량·도수를 채워줘요.</p><button class="btn primary" data-act="add">+ 술·재료 추가</button></section>`;
  const tracked = its.filter(i => isTracked(i.kind)), pantry = its.filter(i => !isTracked(i.kind));
  const makeable = RECIPES.filter(r => check(r, stock()).ok).length;
  const out = groupOrder(tracked).map(([g, label, list]) => `<div class="group-title">${label} · ${list.length}</div><div class="shelf">${list.map(it => {
    const lv = bottleLevel(it), ppm = perMl(it.price, it.volume);
    return `<button class="bottle" data-edit="${esc(it.id)}"><span class="kind">${esc(kindLabel(it.kind))}${it.abv ? ` · ${esc(it.abv)}%` : ""}</span><b>${esc(it.name)}</b>${itemRating(it) ? `<span class="bstar">${starStr(itemRating(it))}</span>` : ""}${(it.flavors || []).length ? `<span class="bflv">${esc(it.flavors.slice(0, 3).join(" · "))}</span>` : ""}${it.note ? `<span class="bnote">${esc(it.note)}</span>` : ""}
      <div class="level ${lv < .15 ? "low" : ""}"><i style="width:${lv * 100}%"></i></div>
      <span class="meta"><span class="num">${Math.round(it.remaining || 0)} / ${it.volume}ml</span><span>${ppm ? `한 잔 ${won(ppm * SHOT)}` : ""}</span></span></button>`;
  }).join("")}</div>`).join("");
  const pantryHtml = pantry.length ? `<div class="group-title">탄산·주스·시럽·가니쉬 <span class="note">(눌러서 있음/다 씀)</span></div><div class="pantry">${pantry.map(it => `<button class="${it.have === false ? "out" : ""}" data-toggle="${esc(it.id)}">${esc(it.name || kindLabel(it.kind))}</button>`).join("")}<button data-act="add">+ 추가</button></div>` : "";
  return `<h1>내 홈바</h1><p class="lead">술 ${tracked.length}병 · 재료 ${pantry.length}개 · 지금 만들 수 있는 칵테일 <b style="color:var(--amber-2)">${makeable}개</b></p>${out}${pantryHtml}${fridgeHtml()}`;
}
function fridgeHtml(){
  if (!sb || !S.user) return "";
  const fi = S.fridge.map(f => ({ f, k: fridgeKind(f.name) })).filter(x => x.k && KINDS[x.k]);
  const base = RECIPES.filter(r => check(r, items()).ok).length, withF = RECIPES.filter(r => check(r, [...items(), ...(S.useFridge ? fridgeItems() : [])]).ok).length;
  return `<div class="group-title">🧊 Home & Living 냉장고에서 <span class="note">(자동으로 가져와요)</span></div>
    <section class="sheet fridge-box"><label class="fridge-tog"><input type="checkbox" id="useFridge" ${S.useFridge ? "checked" : ""}> 냉장고 재료도 칵테일 재료로 쓰기</label>
      ${fi.length ? `<div class="pantry">${fi.map(x => `<span class="fchip">${esc(x.f.name)} <small>→ ${esc(kindLabel(x.k))}</small></span>`).join("")}</div>
      <p class="note" style="margin:0">${S.useFridge && withF > base ? `냉장고 덕분에 만들 수 있는 칵테일이 <b style="color:var(--amber-2)">${withF - base}개</b> 늘었어요.` : S.useFridge ? "지금 냉장고 재료로 새로 열리는 칵테일은 없어요." : "꺼져 있어요."}</p>`
      : `<p class="note" style="margin:0">냉장고에 레몬·라임·탄산수·토닉·진저에일·우유·맥주 같은 재료를 등록하면 여기에 나타나요.</p>`}</section>`;
}
function groupOrder(list){ return GROUPS.map(([g, label]) => [g, label, list.filter(i => (KINDS[i.kind] || [])[1] === g)]).filter(x => x[2].length); }

function recipeCard(r, its){
  const c = check(r, its);
  const ingHtml = r.ings.map(g => {
    const use = c.uses.find(u => u.k === g.k);
    const miss = !use && !g.opt;
    let pickSel = "";
    if (use && use.items.length > 1 && isTracked(use.sub || g.k)) {
      const cur = S.pick[r.id + "|" + g.k] || use.items[0].id;
      pickSel = `<select data-pick="${esc(r.id + "|" + g.k)}" aria-label="쓸 병">${use.items.map(it => `<option value="${esc(it.id)}" ${it.id === cur ? "selected" : ""}>${esc(it.name)}</option>`).join("")}</select>`;
    } else if (use && isTracked(use.sub || g.k)) pickSel = `<span class="note">${esc(use.items[0].name)}</span>`;
    return `<li class="${miss ? "miss" : g.opt ? "opt" : ""}"><span>${esc(kindLabel(g.k))}${use && use.sub ? ` <span class="note">→ ${esc(kindLabel(use.sub))}로 대체</span>` : ""}${g.note ? ` <span class="note">${esc(g.note)}</span>` : ""}${miss ? " · 없음" : g.opt && !use ? " · 선택" : ""} ${pickSel}</span><span class="ml">${g.ml ? g.ml + "ml" : ""}</span></li>`;
  }).join("");
  const cost = c.ok ? c.uses.reduce((a, u) => { const it = its.find(x => x.id === (S.pick[r.id + "|" + u.k] || u.items[0].id)) || u.items[0]; const p = perMl(it.price, it.volume); return a + (p && u.ml ? p * u.ml : 0); }, 0) : 0;
  return `<article class="rcard"><header><div><h3>${esc(r.name)}</h3><div class="en">${esc(r.en)} · ${esc(r.glass)}${recipeRating(r.id) ? ` · <b class="rstar">${starStr(recipeRating(r.id))}</b>` : ""}</div></div>${c.ok ? `<span class="pill ok">만들 수 있어요</span>` : c.missing.length === 1 ? `<span class="pill warn">${esc(c.missing[0].label)}만 있으면</span>` : `<span class="pill bad">${c.missing.length}개 부족</span>`}</header>
    <ul class="ings">${ingHtml}</ul><p class="method">${esc(r.method)}</p>
    <div class="row" style="justify-content:space-between"><div class="tags">${r.tags.slice(0, 3).map(t => `<span>${esc(t)}</span>`).join("")}</div>${c.ok ? `<span class="row">${cost ? `<span class="note">한 잔 약 ${won(cost)}</span>` : ""}<button class="btn sm primary" data-make="${esc(r.id)}">만들었어요</button></span>` : ""}</div></article>`;
}
function viewRec(){
  const its = stock();
  const scored = RECIPES.map(r => ({ r, c: check(r, its), s: score(r, S.mood, S.food) + (recipeRating(r.id) || 0) * 0.4 }));
  const can = scored.filter(x => x.c.ok).sort((a, b) => b.s - a.s);
  const one = scored.filter(x => x.c.missing.length === 1).sort((a, b) => b.s - a.s).slice(0, 6);
  const top = S.mood || S.food ? can.filter(x => score(x.r, S.mood, S.food) > 0) : can;
  const neat = items().filter(i => NEAT_KINDS.includes(i.kind) && (i.remaining || 0) > 0 && (!S.flv || (i.flavors || []).includes(S.flv))).sort((a, b) => (itemRating(b) || 0) - (itemRating(a) || 0) || (b.remaining || 0) - (a.remaining || 0)).slice(0, 8);
  const hist = (S.data.history || []).slice(-8).reverse();
  return `<div class="row" style="justify-content:space-between;align-items:flex-end"><div><h1>오늘 뭐 마실까</h1><p class="lead" style="margin-bottom:12px">기분이나 안주를 고르면 지금 있는 재료로 만들 수 있는 것만 골라줘요.</p></div><button class="btn" data-act="menu" style="margin-bottom:14px">🍹 손님 메뉴판</button></div>
    <section class="sheet grid">
      <div><div class="label" style="margin-bottom:8px">기분</div><div class="chips">${MOODS.map(m => `<button data-mood="${esc(m)}" aria-pressed="${S.mood === m}">${esc(m)}</button>`).join("")}</div></div>
      <div><div class="label" style="margin-bottom:8px">안주</div><div class="chips">${FOODS.map(f => `<button data-food="${esc(f)}" aria-pressed="${S.food === f}">${esc(f)}</button>`).join("")}</div></div>
    </section>
    ${anjuHtml(can)}
    <section class="ai-box" style="margin-top:14px">
      <div class="row" style="justify-content:space-between"><b>✦ AI 바텐더</b><span class="note">내 재고만 보고 추천해요</span></div>
      <div class="ai-ask"><input id="aiQ" placeholder="${esc(S.food ? `${S.food}에 어울리는 하이볼 추천해줘` : "예: 족발에 어울리는 하이볼 추천해줘")}" value="${esc(S.ai.q)}" maxlength="300"><button class="btn primary" data-act="askAI" ${S.ai.busy || !sb || !S.user ? "disabled" : ""}>${S.ai.busy ? "…" : "물어보기"}</button></div>
      ${!sb || !S.user ? `<p class="note" style="margin:0">AI 바텐더는 로그인하면 쓸 수 있어요.</p>` : ""}
      ${S.ai.text || S.ai.busy ? `<div class="ai-answer" id="aiA">${md(S.ai.text) || `<span class="typing"><i></i><i></i><i></i></span>`}</div>` : ""}
    </section>
    <h2 style="margin-top:22px">${S.mood || S.food ? "딱 맞는 것" : "지금 만들 수 있어요"} <small>${top.length}개</small></h2>
    ${top.length ? `<div class="recipes">${top.map(x => recipeCard(x.r, its)).join("")}</div>` : `<section class="sheet empty"><strong>${its.length ? "조건에 맞는 칵테일이 없어요" : "재고를 먼저 등록해 주세요"}</strong>${its.length ? "다른 기분·안주를 고르거나 AI 바텐더에게 물어보세요." : ""}</section>`}
    ${one.length ? `<h2 style="margin-top:22px">하나만 사면 돼요 <small>장보기 참고</small></h2><div class="recipes">${one.map(x => recipeCard(x.r, its)).join("")}</div>` : ""}
    <h2 style="margin-top:22px">니트로 한 잔 <small>맛으로 고르기</small></h2>
    <section class="sheet grid"><div class="chips">${FLAVORS.map(f => `<button data-flv="${esc(f)}" aria-pressed="${S.flv === f}">${esc(f)}</button>`).join("")}</div>
      ${neat.length ? `<div class="neat">${neat.map(i => `<button class="neat-row" data-edit="${esc(i.id)}"><span><b>${esc(i.name)}</b> <span class="note">${esc(kindLabel(i.kind))}${(i.flavors || []).length ? " · " + esc(i.flavors.join(", ")) : ""}</span></span><span class="num">${itemRating(i) ? `<b class="rstar">${starStr(itemRating(i))}</b> ` : ""}<span class="note">${Math.round(i.remaining)}ml</span></span></button>`).join("")}</div>` : `<p class="note" style="margin:0">${S.flv ? `'${esc(S.flv)}' 태그가 붙은 술이 없어요. 병을 눌러 맛 태그를 달아 주세요.` : "술이 없어요."}</p>`}
    </section>
    ${hist.length ? `<h2 style="margin-top:22px">최근 마신 것 <small>별점은 추천 순서에 반영돼요</small></h2><section class="sheet">${hist.map(h => `<div class="purch"><span>${esc(h.date.slice(5).replace("-", "."))} · <b>${esc(h.name)}</b>${h.note ? ` <span class="note">${esc(h.note)}</span>` : ""}</span><span class="rstar">${h.rating ? "★".repeat(h.rating) : `<button class="btn sm" data-rate="${esc(h.hid || "")}">별점 주기</button>`}</span></div>`).join("")}</section>` : ""}`;
}
function anjuHtml(can){
  if (!S.fridge.length) return "";
  const { tags, snacks } = fridgeFoods(), keys = Object.keys(tags).filter(t => FOODS.includes(t));
  if (!keys.length && !snacks.length) return "";
  const rows = keys.slice(0, 4).map(t => { const best = can.filter(x => x.r.pair.includes(t)).slice(0, 2).map(x => x.r.name);
    return `<button class="anju-row" data-food="${esc(t)}"><span><b>${esc(tags[t].slice(0, 2).join(", "))}</b> <span class="note">· ${esc(t)}</span></span><span class="note">${best.length ? "→ " + esc(best.join(", ")) : "어울리는 칵테일 보기"}</span></button>`; }).join("");
  return `<section class="sheet" style="margin-top:14px"><div class="row" style="justify-content:space-between;margin-bottom:6px"><b>🧊 냉장고 안주로 한 잔</b><span class="note">Home & Living 재료</span></div>
    ${rows}${snacks.length ? `<div class="pantry" style="margin-top:8px">${snacks.slice(0, 8).map(n => `<span class="fchip">🥨 ${esc(n)}</span>`).join("")}</div>` : ""}</section>`;
}
function viewBook(){
  const its = stock(), q = S.q.trim().toLowerCase();
  let list = RECIPES.map(r => ({ r, c: check(r, its) }));
  if (S.onlyMake) list = list.filter(x => x.c.ok);
  if (q) list = list.filter(x => (x.r.name + x.r.en + x.r.ings.map(g => kindLabel(g.k)).join("")).toLowerCase().includes(q));
  return `<h1>레시피</h1><p class="lead">기본 레시피 ${RECIPES.length}개. 비율은 한 잔 기준이에요.</p>
    <div class="row" style="margin-bottom:14px"><div class="field" style="flex:1;min-width:180px"><input id="bookQ" placeholder="이름·재료로 찾기 (예: 진, 라임)" value="${esc(S.q)}"></div><label class="switch" for="onlyMake"><input type="checkbox" id="onlyMake" ${S.onlyMake ? "checked" : ""}><span>만들 수 있는 것만</span></label></div>
    ${list.length ? `<div class="recipes">${list.map(x => recipeCard(x.r, its)).join("")}</div>` : `<section class="sheet empty"><strong>찾는 레시피가 없어요</strong>${S.onlyMake ? "'만들 수 있는 것만'을 끄면 전체를 볼 수 있어요." : ""}</section>`}`;
}
function viewPrice(){
  const its = items().filter(i => (i.purchases || []).length || i.price);
  const all = items().flatMap(i => (i.purchases || []).map(p => ({ ...p, name: i.name })));
  const y = today().slice(0, 4), m = today().slice(0, 7);
  const sumY = all.filter(p => p.date.startsWith(y)).reduce((a, p) => a + p.price, 0), sumM = all.filter(p => p.date.startsWith(m)).reduce((a, p) => a + p.price, 0);
  const rows = its.map(i => {
    const ps = (i.purchases || []).map(p => ({ ...p, ppm: perMl(p.price, p.volume) })).filter(p => p.ppm);
    const last = ps[ps.length - 1], best = ps.reduce((a, p) => !a || p.ppm < a.ppm ? p : a, null);
    const ppm = last ? last.ppm : perMl(i.price, i.volume);
    return { i, ppm, best, last, n: ps.length };
  }).sort((a, b) => (a.ppm || 0) - (b.ppm || 0));
  const barPrice = S.data.barPrice || 12000;
  const histM = (S.data.history || []).filter(h => h.date.startsWith(m)), homeCost = histM.reduce((a, h) => a + (h.cost || 0), 0);
  const costed = histM.filter(h => h.cost), avgCost = costed.length ? homeCost / costed.length : null;
  const saved = histM.length * barPrice - homeCost;
  return `<h1>가격</h1><p class="lead">구매 기록으로 ml당 가격을 계산해서, 다음에 살 때 비교 기준으로 써요.</p>
    <section class="sheet report"><h2>이번 달 술값 리포트 <small>${Number(m.slice(5))}월</small></h2>
      <div class="rep-grid"><div><span class="note">술 산 돈</span><b class="num">${won(sumM)}</b></div><div><span class="note">홈바에서 마신 잔</span><b class="num">${histM.length}잔</b></div><div><span class="note">한 잔 평균 원가</span><b class="num">${avgCost ? won(avgCost) : "—"}</b></div><div class="hl"><span class="note">밖에서 마셨다면 아낀 돈</span><b class="num">${won(Math.max(0, saved))}</b></div></div>
      <div class="ai-ask" style="margin-top:12px"><span class="note" style="align-self:center;white-space:nowrap">바 한 잔 기준</span><input id="bar-price" inputmode="numeric" value="${barPrice.toLocaleString("ko-KR")}" style="max-width:120px"><button class="btn sm" data-act="barPrice">적용</button></div>
      <p class="note" style="margin:8px 0 0">'만들었어요'를 누른 잔이 기록돼요. 원가는 병 가격을 넣은 술만 계산돼요.${S.user && S.data.money.enabled ? " 술 구매는 Money📖 가계부에도 지출로 들어가요." : ""}</p></section>
    <div class="grid g2"><section class="sheet stat"><span class="note">이번 달 술값</span><b class="num">${won(sumM)}</b></section><section class="sheet stat"><span class="note">${y}년 술값</span><b class="num">${won(sumY)}</b></section></div>
    <section class="sheet" style="margin-top:14px"><h2>병별 단가 <small>한 잔 = ${SHOT}ml</small></h2>
    ${rows.length ? `<div class="tablewrap"><table><thead><tr><th>술</th><th class="n">ml당</th><th class="n">한 잔</th><th class="n">최저가 기록</th></tr></thead><tbody>${rows.map(({ i, ppm, best, n }) => `<tr data-edit="${esc(i.id)}" style="cursor:pointer"><td><b>${esc(i.name)}</b><div class="note">${esc(kindLabel(i.kind))} · ${i.volume}ml · 구매 ${n}번</div></td><td class="n num">${ppm ? ppm.toFixed(1) + "원" : "—"}</td><td class="n num">${ppm ? won(ppm * SHOT) : "—"}</td><td class="n">${best ? `<span class="num">${won(best.price)}</span><div class="note">${esc(best.store || "")} ${esc(best.date.slice(2).replace(/-/g, "."))}</div>` : "—"}</td></tr>`).join("")}</tbody></table></div>`
      : `<p class="note">술을 등록할 때 가격을 넣거나, 병을 눌러 구매 기록을 추가하면 여기서 비교해요.</p>`}
    </section>
    <p class="note">다음에 살 때 이 표의 'ml당' 가격보다 싸면 이득이에요. 용량이 달라도(700ml·1L) ml당으로 바로 비교할 수 있어요.</p>`;
}
const wishes = () => (S.data.wishlist = S.data.wishlist || []);
// ---- 별점·맛 태그 ----
const FLAVORS = ["스모키", "셰리", "버번·바닐라", "과일", "꽃·허브", "스파이시", "부드러움", "진함·강함"];
const FLAVOR_GUESS = [[/라프로익|라가불린|아드벡|탈리스커|보모어|더블블랙|피트|스모키/, ["스모키", "진함·강함"]], [/셰리|쉐리|글렌드로낙|맥캘란|발렌타인 2|윈저|골드론/, ["셰리", "부드러움"]], [/버번|짐빔|와일드터키|에반|엔젤스|메이커스|버팔로|bourbon/i, ["버번·바닐라"]], [/와일드터키 101|101/, ["진함·강함", "스파이시"]], [/그린|글렌그란트|글렌피딕|그란츠|트리플우드/, ["과일"]], [/제임슨|산토리|골든블루|블론드|블렌드|하이볼/, ["부드러움"]], [/골드리저브|블랙루비|21년|시바스|듀어스|조니워커 블랙/, ["부드러움", "과일"]], [/레드|티처스|커티삭|스코티시/, ["스파이시"]], [/생 제르망|엘더/, ["꽃·허브"]], [/화요|안동|만월/, ["진함·강함"]], [/코냑|브랜디/, ["과일", "부드러움"]]];
function guessFlavors(it){ const out = new Set(); for (const [re, f] of FLAVOR_GUESS) if (re.test(it.name || "")) f.forEach(x => out.add(x)); return [...out]; }
function migrate(){
  let changed = false;
  for (const it of items()) if (!it.flavors && ["whisky", "brandy", "korean_soju", "tequila", "rum", "gin", "elderflower"].includes(it.kind)) { it.flavors = guessFlavors(it); changed = true; }
  return changed;
}
const avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const recipeRating = id => avg((S.data.history || []).filter(h => h.id === id && h.rating).map(h => h.rating));
const itemRating = it => avg((it.notes || []).filter(n => n.rating).map(n => n.rating));
const starStr = r => r ? `★${r.toFixed(1)}` : "";
const NEAT_KINDS = ["whisky", "brandy", "korean_soju", "tequila", "rum", "trad", "baijiu", "umeshu", "liqueur"];
function lowestPerMl(kind, name){
  const ps = items().filter(i => i.kind === kind && (!name || i.name === name)).flatMap(i => (i.purchases || []).map(p => perMl(p.price, p.volume))).filter(Boolean);
  return ps.length ? Math.min(...ps) : null;
}
function viewWish(){
  const its = items(), list = wishes().slice().sort((a, b) => (b.priority || 1) - (a.priority || 1) || unlocks(b.kind, its).length - unlocks(a.kind, its).length);
  const sugg = bestBuys(its, 6).filter(x => !wishes().some(w => w.kind === x.k));
  const stars = n => "★★★".slice(0, n) + "☆☆☆".slice(0, 3 - n);
  return `<h1>위시리스트</h1><p class="lead">사고 싶은 술을 모아두고, 사면 새로 만들 수 있는 칵테일을 미리 확인해요.</p>
    <div class="row" style="margin-bottom:14px"><button class="btn primary" data-act="wishNew">+ 사고 싶은 술 추가</button></div>
    ${list.length ? `<div class="recipes">${list.map(w => {
      const un = unlocks(w.kind, its), low = lowestPerMl(w.kind);
      const tppm = w.target && w.volume ? w.target / w.volume : null;
      return `<article class="rcard wish"><header><div><h3>${esc(w.name || kindLabel(w.kind))}</h3><div class="en">${esc(kindLabel(w.kind))}${w.volume ? ` · ${w.volume}ml` : ""}</div></div><span class="stars" title="우선순위">${stars(w.priority || 1)}</span></header>
        ${w.target ? `<div class="row" style="justify-content:space-between"><span class="note">목표가</span><b class="num">${won(w.target)}${tppm ? ` <span class="note">(ml당 ${tppm.toFixed(1)}원)</span>` : ""}</b></div>` : ""}
        ${(w.prices || []).length ? (() => { const lo = w.prices.reduce((a, p) => !a || p.price < a.price ? p : a, null); return `<div class="row" style="justify-content:space-between"><span class="note">본 최저가 · ${esc(lo.store || "")}</span><b class="num">${won(lo.price)} ${w.target && lo.price <= w.target ? `<span class="pill ok">목표가 이하 발견!</span>` : ""}</b></div>`; })() : ""}
        ${low ? `<div class="note">지금까지 산 ${esc(kindLabel(w.kind))} 최저 ml당 ${low.toFixed(1)}원${tppm ? (tppm <= low ? " · 목표가가 더 싸요 👍" : " · 예전보다 비싸요") : ""}</div>` : ""}
        ${w.store || w.note ? `<div class="note">${esc([w.store, w.note].filter(Boolean).join(" · "))}</div>` : ""}
        <div class="unlock ${un.length ? "" : "none"}">${un.length ? `사면 <b>${un.length}개</b> 새로 만들 수 있어요: ${esc(un.slice(0, 6).map(r => r.name).join(", "))}${un.length > 6 ? " 외" : ""}` : "새로 열리는 레시피는 없어요 (그대로 마시기 좋은 술)"}</div>
        <div class="row" style="justify-content:flex-end"><button class="btn sm" data-wishedit="${esc(w.id)}">수정</button><button class="btn sm primary" data-wishbuy="${esc(w.id)}">샀어요</button></div></article>`;
    }).join("")}</div>` : `<section class="sheet empty"><strong>위시리스트가 비어 있어요</strong>사고 싶은 술을 담아두면 마트·면세점에서 바로 확인할 수 있어요.</section>`}
    ${sugg.length ? `<h2 style="margin-top:22px">사면 레시피가 가장 많이 열리는 재료 <small>내 재고 기준</small></h2><div class="sheet">${sugg.map(x => `<div class="sugg"><span><b>${esc(x.label)}</b> <span class="note">· ${x.count}개 레시피가 열려요</span></span><button class="btn sm" data-wishadd="${esc(x.k)}">위시에 담기</button></div>`).join("")}</div>` : ""}`;
}
function md(text){
  const lines = esc(text).split("\n"); let html = "", list = null;
  const inline = s => s.replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  const close = () => { if (list) { html += `</${list}>`; list = null; } };
  for (const l of lines) { let m;
    if ((m = l.match(/^\s*[-•*]\s+(.*)/))) { if (list !== "ul") { close(); html += "<ul>"; list = "ul"; } html += `<li>${inline(m[1])}</li>`; }
    else if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== "ol") { close(); html += "<ol>"; list = "ol"; } html += `<li>${inline(m[1])}</li>`; }
    else if ((m = l.match(/^#{1,4}\s+(.*)/))) { close(); html += `<h4>${inline(m[1])}</h4>`; }
    else if (!l.trim()) close(); else { close(); html += `<p>${inline(l)}</p>`; } }
  close(); return html;
}

// ---------- 모달: 술·재료 추가/수정, 설정 ----------
let MOD = null;
function kindOptions(sel){ return GROUPS.map(([g, label]) => `<optgroup label="${label}">${Object.entries(KINDS).filter(([, v]) => v[1] === g).map(([k, v]) => `<option value="${k}" ${k === sel ? "selected" : ""}>${esc(v[0])}</option>`).join("")}</optgroup>`).join(""); }
function openItem(id){
  const it = id ? items().find(i => i.id === id) : null;
  MOD = { type: "item", id: it ? it.id : null, d: it ? JSON.parse(JSON.stringify(it)) : { kind: "whisky", name: "", volume: 700, remaining: 700, abv: "", price: 0, purchases: [], have: true }, busy: false, addBuy: !it };
  renderModal();
}
function renderModal(){
  const root = $("#modalRoot");
  if (!MOD) { root.innerHTML = ""; return; }
  if (MOD.type === "rate") {
    root.innerHTML = `<div class="modal" data-act="close"><div class="box" role="dialog" aria-label="별점">
      <b style="font-size:17px">${esc(MOD.name)} 어땠어요?</b>
      <div class="stars-in big">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-star="${n}" class="${MOD.rating >= n ? "on" : ""}" aria-label="${n}점">★</button>`).join("")}</div>
      <div class="field"><input id="rt-memo" placeholder="한 줄 메모 (예: 탄산 더 많이, 레몬 추가)" maxlength="80"></div>
      <div class="row" style="justify-content:space-between"><button class="btn" data-act="close">건너뛰기</button><button class="btn primary" data-act="rateSave">저장</button></div>
    </div></div>`;
    return;
  }
  if (MOD.type === "menu") {
    const its = stock(), can = RECIPES.filter(r => check(r, its).ok).sort((a, b) => (recipeRating(b.id) || 0) - (recipeRating(a.id) || 0));
    const groups = [["하이볼", can.filter(r => r.tags.includes("하이볼"))], ["칵테일", can.filter(r => !r.tags.includes("하이볼"))]];
    const sel = MOD.sel ? RECIPES.find(r => r.id === MOD.sel) : null;
    root.innerHTML = `<div class="menu-full"><div class="menu-box">
      <div class="row" style="justify-content:space-between"><div><div class="menu-brand">Home Bar🍸</div><div class="note">오늘의 메뉴 · ${can.length}가지</div></div><button class="btn sm" data-act="close">닫기</button></div>
      ${sel ? `<div class="menu-detail"><button class="btn sm" data-menusel="">‹ 메뉴</button><h2 class="menu-title">${esc(sel.name)}</h2><div class="note">${esc(sel.en)} · ${esc(sel.glass)}</div>
        <ul class="menu-ings">${sel.ings.filter(g => !g.opt || check(sel, its).uses.some(u => u.k === g.k)).map(g => `<li><span>${esc(kindLabel(g.k))}${g.note ? ` <small>${esc(g.note)}</small>` : ""}</span><b>${g.ml ? g.ml + "ml" : ""}</b></li>`).join("")}</ul>
        <p class="menu-method">${esc(sel.method)}</p><div class="tags">${sel.tags.map(t => `<span>${esc(t)}</span>`).join("")}</div></div>`
      : groups.filter(g => g[1].length).map(([label, list]) => `<div class="menu-sec">${label}</div>${list.map(r => `<button class="menu-item" data-menusel="${esc(r.id)}"><span><b>${esc(r.name)}</b><small>${esc(r.ings.filter(g => g.ml).map(g => kindLabel(g.k)).join(" · "))}</small></span><span>${r.tags.filter(t => t !== "하이볼").slice(0, 2).map(t => `<i>${esc(t)}</i>`).join("")}</span></button>`).join("")}`).join("")}
    </div></div>`;
    return;
  }
  if (MOD.type === "wish") {
    const w = MOD.d, un = unlocks(w.kind, items());
    root.innerHTML = `<div class="modal" data-act="close"><div class="box" role="dialog" aria-label="위시리스트">
      <div class="row" style="justify-content:space-between"><b style="font-size:17px">${MOD.id ? "위시 수정" : "사고 싶은 술"}</b><button class="btn sm" data-act="close">닫기</button></div>
      <div class="grid g2">
        <div class="field"><label class="label" for="ws-kind">종류</label><select id="ws-kind">${kindOptions(w.kind)}</select></div>
        <div class="field"><label class="label" for="ws-name">이름</label><input id="ws-name" value="${esc(w.name)}" placeholder="예: 탱커레이 넘버텐" maxlength="40"></div>
        <div class="field"><label class="label" for="ws-target">목표가 (이 가격 이하면 사기)</label><input id="ws-target" inputmode="numeric" value="${w.target ? w.target.toLocaleString("ko-KR") : ""}" placeholder="예: 45,000"></div>
        <div class="field"><label class="label" for="ws-vol">용량(ml)</label><input id="ws-vol" inputmode="numeric" value="${w.volume || ""}" placeholder="700"></div>
        <div class="field"><label class="label" for="ws-store">어디서 살까</label><input id="ws-store" value="${esc(w.store || "")}" placeholder="예: 면세점, 트레이더스" maxlength="30"></div>
        <div class="field"><label class="label" for="ws-note">메모</label><input id="ws-note" value="${esc(w.note || "")}" placeholder="예: 하이볼용, 선물용" maxlength="60"></div>
      </div>
      <div class="sheet" style="background:var(--sunk);box-shadow:none;display:grid;gap:8px"><b>본 가격 기록</b>
        ${(w.prices || []).slice().reverse().map(p => `<div class="purch"><span>${esc(p.date.slice(2).replace(/-/g, "."))} · ${esc(p.store || "")}</span><span class="num">${won(p.price)}${w.target && p.price <= w.target ? ` <span class="pill ok">목표가 이하</span>` : ""}</span></div>`).join("") || `<p class="note" style="margin:0">마트·면세점에서 본 가격을 적어두면 최저가를 비교해요.</p>`}
        <div class="ai-ask"><input id="wp-price" inputmode="numeric" placeholder="본 가격" style="max-width:130px"><input id="wp-store" placeholder="어디서 (예: 면세점)"><button class="btn sm" type="button" data-act="wishPriceAdd">기록</button></div></div>
      <div class="field"><span class="label">우선순위</span><div class="chips">${[[3, "꼭 사기 ★★★"], [2, "사고 싶음 ★★"], [1, "언젠가 ★"]].map(([n, l]) => `<button type="button" data-wprio="${n}" aria-pressed="${(w.priority || 1) === n}">${l}</button>`).join("")}</div></div>
      <p class="note" style="margin:0">${un.length ? `사면 새로 만들 수 있는 칵테일 ${un.length}개: ${esc(un.slice(0, 8).map(r => r.name).join(", "))}` : "이 종류를 사도 새로 열리는 레시피는 없어요."}</p>
      <div class="row" style="justify-content:space-between">${MOD.id ? `<button class="btn danger" data-act="wishDel">삭제</button>` : "<span></span>"}<button class="btn primary" data-act="wishSave" style="min-width:120px">저장</button></div>
    </div></div>`;
    return;
  }
  if (MOD.type === "settings") {
    const m = S.data.money, mo = S.money;
    root.innerHTML = `<div class="modal" data-act="close"><div class="box"><div class="row" style="justify-content:space-between"><b style="font-size:17px">설정</b><button class="btn sm" data-act="close">닫기</button></div>
      <p class="note" style="margin:0">${S.user ? `로그인: ${esc(S.user.email || "")}` : "로그인하지 않았어요. 이 기기에만 저장돼요."}</p>
      <div class="sheet" style="background:var(--sunk);box-shadow:none;display:grid;gap:12px"><b>Money📖 가계부 연동</b>
        <label class="switch" for="m-on"><input type="checkbox" id="m-on" ${m.enabled ? "checked" : ""}><span>술을 살 때 가계부 지출로도 기록</span></label>
        ${mo ? `<div class="grid g2"><div class="field"><label class="label" for="m-cat">카테고리</label><select id="m-cat">${mo.cats.map(c => `<option value="${esc(c.id)}" ${c.id === m.cat ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></div>
        <div class="field"><label class="label" for="m-method">결제 카드</label><select id="m-method"><option value="">선택 안 함</option>${[...mo.cards, "현금", "계좌이체"].map(c => `<option ${c === m.method ? "selected" : ""}>${esc(c)}</option>`).join("")}</select></div></div>` : `<p class="note" style="margin:0">로그인하면 Money📖의 카드·카테고리를 불러와요.</p>`}
      </div>
      ${S.status === "error" ? `<p class="err">${esc(S.err || "")}</p>` : ""}
      <div class="row">${S.user ? `<button class="btn danger" data-act="logout">로그아웃</button>` : sb ? `<button class="btn primary" data-act="goLogin">로그인</button>` : ""}<a class="btn" href="../moneybook/" style="text-decoration:none">Money📖 열기</a></div>
    </div></div>`;
    return;
  }
  const d = MOD.d, tracked = isTracked(d.kind), ppm = perMl(d.price, d.volume);
  root.innerHTML = `<div class="modal" data-act="close"><div class="box" role="dialog" aria-label="술·재료">
    <div class="row" style="justify-content:space-between"><b style="font-size:17px">${MOD.id ? "수정" : "술·재료 추가"}</b><button class="btn sm" data-act="close">닫기</button></div>
    ${sb && S.user ? `<label class="btn teal" for="lbl-photo" style="text-align:center">${MOD.busy ? "AI가 라벨을 읽는 중…" : "📷 라벨 사진으로 채우기"}<input id="lbl-photo" type="file" accept="image/*" hidden></label>` : ""}
    <div class="grid g2">
      <div class="field"><label class="label" for="it-kind">종류</label><select id="it-kind">${kindOptions(d.kind)}</select></div>
      <div class="field"><label class="label" for="it-name">이름</label><input id="it-name" value="${esc(d.name)}" placeholder="${esc(tracked ? "예: 짐빔 화이트" : kindLabel(d.kind))}" maxlength="40"></div>
      ${tracked ? `<div class="field"><label class="label" for="it-vol">용량(ml)</label><input id="it-vol" inputmode="numeric" value="${d.volume || ""}"></div>
      <div class="field"><label class="label" for="it-abv">도수(%)</label><input id="it-abv" inputmode="decimal" value="${esc(d.abv)}"></div>` : ""}
    </div>
    ${NEAT_KINDS.includes(d.kind) ? `<div class="field"><span class="label">맛 태그</span><div class="chips">${FLAVORS.map(f => `<button type="button" data-flvt="${esc(f)}" aria-pressed="${(d.flavors || []).includes(f)}">${esc(f)}</button>`).join("")}</div></div>` : ""}
    ${tracked ? `<div class="sheet" style="background:var(--sunk);box-shadow:none;display:grid;gap:10px"><div class="row" style="justify-content:space-between"><b>시음 노트</b>${itemRating(d) ? `<span class="rstar">${starStr(itemRating(d))}</span>` : ""}</div>
      ${(d.notes || []).slice().reverse().map(n => `<div class="purch"><span>${esc(n.date.slice(2).replace(/-/g, "."))} ${n.text ? esc(n.text) : ""}</span><span class="rstar">${n.rating ? "★".repeat(n.rating) : ""}</span></div>`).join("")}
      <div class="stars-in">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-nstar="${n}" class="${(MOD.nstar || 0) >= n ? "on" : ""}" aria-label="${n}점">★</button>`).join("")}</div>
      <div class="ai-ask"><input id="nt-text" placeholder="예: 니트로 바닐라 향, 하이볼은 탄산 많이" maxlength="120"><button class="btn sm" type="button" data-act="noteAdd">추가</button></div></div>` : ""}
    <div class="field"><label class="label" for="it-note">메모</label><input id="it-note" value="${esc(d.note || "")}" placeholder="예: 선물 받은 것, 하이볼용" maxlength="60"></div>
    ${tracked ? `<div class="field"><label class="label" for="it-rem">남은 양 <b id="remOut" style="color:var(--amber-2)">${Math.round(d.remaining || 0)}ml (${Math.round(bottleLevel(d) * 100)}%)</b></label><input type="range" class="slider" id="it-rem" min="0" max="${d.volume || 700}" step="5" value="${d.remaining || 0}"><div class="row">${[1, .75, .5, .25, 0].map(f => `<button class="btn sm" type="button" data-lvl="${f}">${f === 1 ? "가득" : f === 0 ? "다 씀" : f * 100 + "%"}</button>`).join("")}</div></div>`
      : `<label class="switch" for="it-have"><input type="checkbox" id="it-have" ${d.have !== false ? "checked" : ""}><span>지금 있어요</span></label>`}
    ${tracked ? `<div class="sheet" style="background:var(--sunk);box-shadow:none;display:grid;gap:10px"><div class="row" style="justify-content:space-between"><b>구매 기록</b>${ppm ? `<span class="note">ml당 ${ppm.toFixed(1)}원 · 한 잔 ${won(ppm * SHOT)}</span>` : ""}</div>
      ${(d.purchases || []).slice().reverse().map(p => `<div class="purch"><span>${esc(p.date)} · ${esc(p.store || "")}</span><span class="num">${won(p.price)} <span class="note">(${p.volume}ml)</span></span></div>`).join("") || `<p class="note" style="margin:0">아직 구매 기록이 없어요.</p>`}
      ${MOD.addBuy ? `<div class="grid g2"><div class="field"><label class="label" for="bp-price">산 가격</label><input id="bp-price" inputmode="numeric" placeholder="예: 32,000"></div><div class="field"><label class="label" for="bp-store">산 곳</label><input id="bp-store" placeholder="예: 트레이더스" maxlength="20"></div><div class="field"><label class="label" for="bp-date">날짜</label><input id="bp-date" type="date" value="${today()}"></div></div>
        ${S.user && S.data.money.enabled ? `<p class="note" style="margin:0">저장하면 Money📖 가계부에도 지출로 기록돼요 (설정에서 끌 수 있어요).</p>` : ""}` : `<button class="btn sm" data-act="addBuy" type="button">+ 새로 산 기록 추가</button>`}
    </div>` : ""}
    <div class="row" style="justify-content:space-between">${MOD.id ? `<button class="btn danger" data-act="delItem">삭제</button>` : "<span></span>"}<button class="btn primary" data-act="saveItem" style="min-width:120px">저장</button></div>
  </div></div>`;
}
function readWishForm(){
  const w = MOD.d;
  w.kind = $("#ws-kind").value; w.name = $("#ws-name").value.trim(); w.target = parseAmt($("#ws-target").value); w.volume = parseAmt($("#ws-vol").value) || null;
  w.store = $("#ws-store").value.trim(); w.note = $("#ws-note").value.trim();
}
function openWish(id, kind){
  const w = id ? wishes().find(x => x.id === id) : null;
  MOD = { type: "wish", id: w ? w.id : null, d: w ? { ...w } : { kind: kind || "gin", name: "", target: 0, volume: kind && KINDS[kind] ? KINDS[kind][2] || null : 700, priority: 2, store: "", note: "", added: today() } };
  renderModal();
}
function readItemForm(){
  const d = MOD.d;
  d.kind = $("#it-kind").value; d.name = $("#it-name").value.trim(); if ($("#it-note")) d.note = $("#it-note").value.trim();
  if (isTracked(d.kind)) {
    if ($("#it-vol")) d.volume = parseAmt($("#it-vol").value) || KINDS[d.kind][2];
    if ($("#it-abv")) d.abv = $("#it-abv").value.trim();
    if ($("#it-rem")) d.remaining = Math.min(d.volume, Number($("#it-rem").value));
  } else if ($("#it-have")) d.have = $("#it-have").checked;
}
async function saveItem(){
  readItemForm();
  const d = MOD.d;
  if (!d.name) d.name = kindLabel(d.kind);
  let buy = null;
  if (MOD.addBuy && $("#bp-price")) {
    const price = parseAmt($("#bp-price").value);
    if (price) { buy = { id: uid(), date: $("#bp-date").value || today(), price, volume: d.volume, store: $("#bp-store").value.trim() }; d.purchases = [...(d.purchases || []), buy]; d.price = price; if (!MOD.id) d.remaining = d.volume; }
  }
  if (MOD.id) { const i = items().findIndex(x => x.id === MOD.id); S.data.items[i] = d; }
  else S.data.items.push({ ...d, id: uid() });
  if (MOD.fromWish) S.data.wishlist = wishes().filter(w => w.id !== MOD.fromWish);
  const name = d.name; MOD = null; renderModal(); render(); save();
  if (buy && S.user && S.data.money.enabled) { if (await addMoneyExpense(d, buy)) toast(`${name} 저장 · 가계부에 ${won(buy.price)} 지출 기록`); }
  else toast(`${name} 저장했어요`);
}
async function readLabel(file){
  MOD.busy = true; renderModal();
  try {
    const url = await new Promise((res, rej) => { const u = URL.createObjectURL(file), img = new Image(); img.onload = () => { const s = Math.min(1, 1024 / Math.max(img.width, img.height)); const c = document.createElement("canvas"); c.width = img.width * s; c.height = img.height * s; c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(u); res(c.toDataURL("image/jpeg", .85)); }; img.onerror = () => rej(new Error("사진을 열지 못했어요")); img.src = u; });
    const { data } = await sb.auth.getSession();
    const r = await fetch(CFG.supabaseUrl + "/functions/v1/ai", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + data.session.access_token, apikey: CFG.supabaseAnonKey }, body: JSON.stringify({ mode: "label", images: [url], kinds: Object.keys(KINDS) }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "라벨을 읽지 못했어요");
    const x = j.result || {};
    if (x.kind && KINDS[x.kind]) MOD.d.kind = x.kind;
    if (x.name) MOD.d.name = String(x.name).slice(0, 40);
    if (Number(x.volume_ml)) { MOD.d.volume = Number(x.volume_ml); MOD.d.remaining = MOD.d.volume; }
    if (x.abv) MOD.d.abv = String(x.abv).replace(/[^\d.]/g, "");
    toast("라벨을 읽었어요. 내용을 확인해 주세요");
  } catch (e) { toast(e.message); }
  MOD.busy = false; renderModal();
}

// ---------- AI 바텐더 ----------
async function askAI(){
  const q = ($("#aiQ").value || "").trim() || (S.food ? `${S.food}에 어울리는 하이볼 추천해줘` : "지금 재고로 만들 수 있는 칵테일 추천해줘");
  S.ai = { text: "", busy: true, q }; render();
  const inv = items().map(i => isTracked(i.kind) ? `${kindLabel(i.kind)}: ${i.name} (남은 ${Math.round(i.remaining || 0)}ml${i.abv ? `, ${i.abv}%` : ""})` : `${kindLabel(i.kind)}${i.name && i.name !== kindLabel(i.kind) ? `: ${i.name}` : ""}${i.have === false ? " (다 씀)" : ""}`);
  const can = RECIPES.filter(r => check(r, stock()).ok).map(r => `${r.name}: ${r.ings.filter(g => g.ml).map(g => `${kindLabel(g.k)} ${g.ml}ml`).join(", ")}`);
  const ctx = JSON.stringify({ 재고: inv, 앱이_찾은_만들수있는_레시피: can, 기분: S.mood, 안주: S.food });
  try {
    const { data } = await sb.auth.getSession();
    const res = await fetch(CFG.supabaseUrl + "/functions/v1/ai", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + data.session.access_token, apikey: CFG.supabaseAnonKey }, body: JSON.stringify({ mode: "bar", messages: [{ role: "user", content: q }], context: ctx }) });
    if (!res.ok) { const j = await res.json().catch(() => ({})); throw new Error(j.error || "AI에 연결하지 못했어요"); }
    const reader = res.body.getReader(), dec = new TextDecoder(); let buf = "", t = 0;
    for (;;) { const { value, done } = await reader.read(); if (done) break; buf += dec.decode(value, { stream: true }); const lines = buf.split("\n"); buf = lines.pop();
      for (const l of lines) { const s = l.trim(); if (!s.startsWith("data:") || s.includes("[DONE]")) continue; try { const j = JSON.parse(s.slice(5)); const c = j.choices?.[0]?.delta?.content; if (c) S.ai.text += c; } catch (e) {} }
      if (Date.now() - t > 80) { t = Date.now(); const el = $("#aiA"); if (el) el.innerHTML = md(S.ai.text) || `<span class="typing"><i></i><i></i><i></i></span>`; } }
  } catch (e) { S.ai.text = "⚠️ " + e.message; }
  S.ai.busy = false; render();
}

// ---------- 공통 ----------
function viewAuth(){
  return `<div class="auth"><div class="sheet"><img src="icons/icon-192.png" alt=""><div><h1 style="margin:0">Home Bar🍸</h1><p class="note" style="margin:4px 0 0">Money📖과 같은 계정으로 로그인해요.</p></div>
    <form class="grid" onsubmit="return false"><div class="field"><label class="label" for="au-email">이메일</label><input id="au-email" type="email" autocomplete="email" autocapitalize="off"></div>
    <div class="field"><label class="label" for="au-pw">비밀번호</label><input id="au-pw" type="password" autocomplete="current-password"></div>
    ${S.authErr ? `<p class="err">${esc(S.authErr)}</p>` : ""}<button class="btn primary" data-act="login" type="submit">로그인</button></form>
    <button class="btn sm" data-act="useLocal" style="justify-self:start">로그인 없이 이 기기에서만 쓰기</button></div></div>`;
}
let renderPending = false;
function softRender(){ const a = document.activeElement; if (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && !MOD) { renderPending = true; return; } if (!MOD) render(); else renderPending = true; }
document.addEventListener("focusout", () => { if (renderPending && !MOD) setTimeout(() => { renderPending = false; render(); }, 0); });
function render(){
  const needAuth = sb && !S.user && !S.local && S.booted;
  $("#app").hidden = !!needAuth; $("#tabbar").hidden = !!needAuth;
  $("#authRoot").innerHTML = needAuth ? viewAuth() : "";
  if (needAuth) return;
  renderTabs(); paintSync();
  const V = { inv: viewInv, rec: viewRec, book: viewBook, wish: viewWish, price: viewPrice };
  $("#main").innerHTML = (V[S.view] || viewInv)();
  let fab = $("#fab");
  if (!fab) { fab = document.createElement("button"); fab.id = "fab"; fab.className = "fab"; fab.setAttribute("aria-label", "술·재료 추가"); fab.textContent = "+"; fab.dataset.act = "add"; document.body.appendChild(fab); }
  fab.hidden = S.view !== "inv" || !items().length;
}

document.addEventListener("click", async e => {
  const b = e.target.closest("[data-act],[data-view],[data-edit],[data-toggle],[data-mood],[data-food],[data-make],[data-lvl],[data-wishedit],[data-wishbuy],[data-wishadd],[data-wprio],[data-flv],[data-rate],[data-star],[data-nstar],[data-flvt],[data-menusel]");
  if (!b) return;
  const d = b.dataset;
  if (d.view) { S.view = d.view; render(); window.scrollTo(0, 0); return; }
  if (d.edit) { openItem(d.edit); return; }
  if (d.wishedit) { openWish(d.wishedit); return; }
  if (d.flv) { S.flv = S.flv === d.flv ? null : d.flv; render(); return; }
  if (d.rate !== undefined) { const h = (S.data.history || []).find(x => x.hid === d.rate); if (h) { MOD = { type: "rate", hid: h.hid, name: h.name, rating: 0 }; renderModal(); } return; }
  if (d.star) { MOD.rating = Number(d.star); const memo = $("#rt-memo") ? $("#rt-memo").value : ""; renderModal(); if ($("#rt-memo")) $("#rt-memo").value = memo; return; }
  if (d.nstar) { readItemForm(); MOD.nstar = Number(d.nstar); const t = $("#nt-text") ? $("#nt-text").value : ""; renderModal(); if ($("#nt-text")) $("#nt-text").value = t; return; }
  if (d.flvt) { readItemForm(); const f = MOD.d.flavors = MOD.d.flavors || []; const i = f.indexOf(d.flvt); if (i >= 0) f.splice(i, 1); else f.push(d.flvt); renderModal(); return; }
  if (d.menusel !== undefined) { MOD.sel = d.menusel || null; renderModal(); const bx = document.querySelector(".menu-box"); if (bx) bx.scrollTop = 0; return; }
  if (d.wishadd) { openWish(null, d.wishadd); return; }
  if (d.wprio) { readWishForm(); MOD.d.priority = Number(d.wprio); renderModal(); return; }
  if (d.wishbuy) {
    const w = wishes().find(x => x.id === d.wishbuy); if (!w) return;
    const vol = w.volume || (KINDS[w.kind] ? KINDS[w.kind][2] : 700);
    MOD = { type: "item", id: null, fromWish: w.id, addBuy: true, busy: false, d: { kind: w.kind, name: w.name || kindLabel(w.kind), volume: vol, remaining: vol, abv: "", price: 0, purchases: [], have: true } };
    renderModal(); const p = $("#bp-price"); if (p && w.target) p.value = w.target.toLocaleString("ko-KR"); const st = $("#bp-store"); if (st && w.store) st.value = w.store;
    return;
  }
  if (d.toggle) { const it = items().find(i => i.id === d.toggle); if (it) { it.have = it.have === false; render(); save(); } return; }
  if (d.mood) { S.mood = S.mood === d.mood ? null : d.mood; render(); return; }
  if (d.food) { S.food = S.food === d.food ? null : d.food; render(); return; }
  if (d.lvl) { readItemForm(); MOD.d.remaining = Math.round(MOD.d.volume * Number(d.lvl)); renderModal(); return; }
  if (d.make) {
    const r = RECIPES.find(x => x.id === d.make), c = check(r, stock()); if (!c.ok) return;
    const used = [];
    for (const u of c.uses) { const k = u.sub || u.k; if (!isTracked(k) || !u.ml) continue; const it = items().find(x => x.id === (S.pick[r.id + "|" + u.k] || u.items[0].id)) || u.items[0]; it.remaining = Math.max(0, (it.remaining || 0) - u.ml); used.push(`${it.name} ${u.ml}ml`); }
    const cost = c.uses.reduce((a, u) => { const it = items().find(x => x.id === (S.pick[r.id + "|" + u.k] || u.items[0].id)) || u.items[0]; const p = perMl(it.price, it.volume); return a + (p && u.ml ? p * u.ml : 0); }, 0);
    const hid = uid();
    S.data.history = [...(S.data.history || []), { hid, date: today(), id: r.id, name: r.name, cost: Math.round(cost) }].slice(-500);
    render(); save(); toast(`${r.name} 🍸 ${used.length ? used.join(", ") + " 차감" : ""}`);
    MOD = { type: "rate", hid, name: r.name, rating: 0 }; renderModal(); return;
  }
  switch (d.act) {
    case "add": openItem(null); break;
    case "rateSave": { const h = (S.data.history || []).find(x => x.hid === MOD.hid); if (h) { h.rating = MOD.rating || null; h.note = ($("#rt-memo").value || "").trim().slice(0, 80); } MOD = null; renderModal(); render(); save(); break; }
    case "noteAdd": { readItemForm(); const t = ($("#nt-text").value || "").trim(); if (!MOD.nstar && !t) { toast("별점이나 메모를 남겨 주세요"); break; } MOD.d.notes = [...(MOD.d.notes || []), { date: today(), rating: MOD.nstar || null, text: t.slice(0, 120) }]; MOD.nstar = 0; renderModal(); toast("노트를 추가했어요. 저장을 눌러 주세요"); break; }
    case "menu": MOD = { type: "menu", sel: null }; renderModal(); break;
    case "wishPriceAdd": { readWishForm(); const p = parseAmt($("#wp-price").value); if (!p) { toast("본 가격을 입력해 주세요"); break; } MOD.d.prices = [...(MOD.d.prices || []), { date: today(), price: p, store: ($("#wp-store").value || "").trim().slice(0, 30) }]; renderModal(); break; }
    case "barPrice": { const v = parseAmt($("#bar-price").value); if (v) { S.data.barPrice = v; save(); render(); toast("기준 가격을 바꿨어요"); } break; }
    case "wishNew": openWish(null); break;
    case "wishSave": { readWishForm(); const w = MOD.d; if (!w.name) w.name = kindLabel(w.kind); if (MOD.id) { const i = wishes().findIndex(x => x.id === MOD.id); S.data.wishlist[i] = w; } else wishes().push({ ...w, id: uid() }); MOD = null; renderModal(); render(); save(); toast(`위시리스트에 ${w.name} 담았어요`); break; }
    case "wishDel": S.data.wishlist = wishes().filter(x => x.id !== MOD.id); MOD = null; renderModal(); render(); save(); break;
    case "close": if (e.target === b) { MOD = null; renderModal(); if (renderPending) { renderPending = false; render(); } } break;
    case "saveItem": saveItem(); break;
    case "delItem": { const name = MOD.d.name; S.data.items = items().filter(i => i.id !== MOD.id); MOD = null; renderModal(); render(); save(); toast(`${name} 삭제했어요`); break; }
    case "addBuy": readItemForm(); MOD.addBuy = true; renderModal(); break;
    case "settings": MOD = { type: "settings" }; renderModal(); break;
    case "askAI": askAI(); break;
    case "logout": try { await sb.auth.signOut(); } catch (err) {} S.user = null; S.local = false; LS.set("local", false); MOD = null; renderModal(); render(); break;
    case "goLogin": S.local = false; LS.set("local", false); MOD = null; renderModal(); render(); break;
    case "useLocal": S.local = true; LS.set("local", true); render(); break;
    case "login": {
      const email = $("#au-email").value.trim(), pw = $("#au-pw").value;
      b.disabled = true; const { error } = await sb.auth.signInWithPassword({ email, password: pw });
      if (error) { S.authErr = /Invalid login/i.test(error.message) ? "이메일 또는 비밀번호가 맞지 않아요." : error.message; render(); }
      break;
    }
  }
});
document.addEventListener("input", e => {
  const el = e.target;
  if (el.id === "it-rem") { const v = Number(el.value), vol = MOD.d.volume || 1; $("#remOut").textContent = `${v}ml (${Math.round(v / vol * 100)}%)`; }
  if (el.id === "bp-price") { const v = fmtAmt(el.value); if (v !== el.value) el.value = v; }
  if (el.id === "bookQ") { S.q = el.value; const pos = el.selectionStart; render(); const n = $("#bookQ"); n.focus(); n.setSelectionRange(pos, pos); }
});
document.addEventListener("change", e => {
  const el = e.target;
  if (el.id === "it-kind") { readItemForm(); const k = MOD.d.kind; if (isTracked(k) && !MOD.id) { MOD.d.volume = KINDS[k][2]; MOD.d.remaining = KINDS[k][2]; } renderModal(); }
  if (el.id === "it-vol") { readItemForm(); renderModal(); }
  if (el.id === "ws-kind") { readWishForm(); if (!MOD.id && KINDS[MOD.d.kind]) MOD.d.volume = KINDS[MOD.d.kind][2] || null; renderModal(); }
  if (el.id === "ws-target") { el.value = fmtAmt(el.value); }
  if (el.id === "lbl-photo") { const f = el.files && el.files[0]; el.value = ""; if (f) { readItemForm(); readLabel(f); } }
  if (el.dataset.pick) { S.pick[el.dataset.pick] = el.value; render(); }
  if (el.id === "onlyMake") { S.onlyMake = el.checked; render(); }
  if (el.id === "m-on") { S.data.money.enabled = el.checked; save(); }
  if (el.id === "m-cat") { S.data.money.cat = el.value; save(); }
  if (el.id === "m-method") { S.data.money.method = el.value; save(); }
});
document.addEventListener("keydown", e => {
  if (e.key === "Escape" && MOD) { MOD = null; renderModal(); }
  if (e.key === "Enter" && e.target.id === "aiQ" && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); askAI(); }
});
window.addEventListener("online", () => { flush(); pull(); });
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") { pull(); flush(); loadFridge(); } });
document.addEventListener("change", e => { if (e.target.id === "useFridge") { S.useFridge = e.target.checked; LS.set("useFridge", S.useFridge); render(); } });

function boot(){
  if (migrate()) { S.pending = true; persist(); }
  S.booted = !sb; render();
  if (sb) {
    sb.auth.onAuthStateChange((ev, session) => setTimeout(() => { S.booted = true; if (session && session.user) onLogin(session.user); else { S.user = null; render(); } }, 0));
  }
  if ("serviceWorker" in navigator) {
    const had = !!navigator.serviceWorker.controller; let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (had && !reloaded && !MOD) { reloaded = true; location.reload(); } });
    navigator.serviceWorker.register("sw.js", { updateViaCache: "none" }).catch(() => {});
  }
}
boot();
})();
