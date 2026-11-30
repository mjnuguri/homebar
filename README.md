# Home Bar🍸

집에 있는 술과 재료로 만들 수 있는 칵테일을 찾고, 병 잔량과 가격(ml당 단가)을 관리하는 설치형 웹앱이에요.
Money📖과 같은 Supabase 프로젝트·계정을 써요.

- 처음 한 번: Supabase SQL Editor에서 `homebar.sql` 실행
- 설치: 아이폰 Safari → 공유 → 홈 화면에 추가 / Mac Safari → 파일 → Dock에 추가
- 기본 레시피와 재료 목록: `bar.js`
- AI 바텐더·라벨 읽기: Money📖 저장소의 `supabase/functions/ai` (mode `bar`, `label`)
- **Home & Living 냉장고 연동 (읽기 전용)**: `living_ingredients`의 레몬·라임·탄산수·토닉·진저에일·우유·맥주 등을 홈바 재료로 함께 써서 만들 수 있는 칵테일을 늘려요(재고 탭 '냉장고 재료도 칵테일 재료로 쓰기'로 켜고 끄기). 홈바 데이터에는 저장하지 않고, 이름 매칭 표는 `bar.js`의 `fridgeKind`·`fridgeAsItems`(Life Hub도 같이 씀)
- **냉장고 안주로 한 잔**: 추천 탭에서 냉장고의 치즈·과일·해산물 등을 안주 태그로 묶어 어울리는 칵테일과 바로 꺼낼 수 있는 안주(소시지·견과 등)를 보여줘요
