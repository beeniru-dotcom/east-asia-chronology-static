====================================================================
동양 4국 연대·음양력 변환기 · HTML / CSS / JS / JSON / Fetch 정적 패키지
생성일시: 2026-12-21T05:38:59.110Z
====================================================================

[포함된 주요 기능]
1. 기본 기준 연도: 서기 1868년 무진년 + 서기/단기/불기 전환 + "오늘" 버튼
2. 자유로운 화면 순서 변경 (드래그 앤 드롭 + 위/아래 버튼 + 기본 순서 복원)
   기본 순서: ① 음력·24절기 변환 → ② 고갑자·삼통력 → ③ 한·중·일·베 왕조 즉위 현황
3. 정밀 음력 ↔ 양력 변환 (서기 1000~2050년) + 윤달 + 24절기(입절시각·72후·한중 농사) + 한식·삼복
4. 고갑자(세양·세음)·삼통력 판별 및 사료 기원후 연대 환산기 (崇禎紀元後再己巳 등)
5. 동양 4개국 역대왕조 대조표 (데스크톱 4열 대조 / 모바일 한눈에 보기)
6. 서양·세계 역법 (그레고리력·로마숫자·율리우스력·이슬람력 AH·히브리력 AM·단기·불기·JD·연호 역검색)
7. 부가 기능 모달 (세기 연표·사건 / 역사 브리핑 / 서양·세계 역법 / 사료 메모)

[폴더 구조]
- index.html                      : 메인 진입 페이지 (GitHub Pages 바로 배포 가능)
- css/style.css                   : 반응형 · 모바일 최적화 · 라이트/다크 스타일
- js/korean-lunar-calendar.min.js : 음양력 변환 엔진 (서기 1000~2050년)
- js/app.js                       : 순수 바닐라 JS (fetch()로 json/*.json 비동기 로드)
- json/manifest.json              : 데이터셋 매니페스트 및 파일 목록
- json/sexagenary.json            : 10천간, 12지지, 60갑자, 고갑자(세양·세음), 납음오행
- json/korea-dynasties.json       : 한국 역대 왕조·군주·연호 데이터
- json/china-dynasties.json       : 중국 역대 왕조·군주·연호 데이터
- json/japan-dynasties.json       : 일본 천황·연호 및 막부(쇼군) 데이터
- json/vietnam-dynasties.json     : 베트남 역대 왕조·군주·연호 데이터
- json/historical-events.json     : 연도별 한국사·동양사·서양사 사건 및 시대 요약
- json/post-epoch-anchors.json    : 숭정기원후·개국·홍무·만력·영력 기원후 기년 기준표
- json/solar-terms.json           : 24절기 천문 황경·72후·한중 전통 농사 데이터
- img/*.svg                       : 파비콘, 엠블럼, 한·중·일·베 인장 SVG

[GitHub Pages 및 로컬 실행 방법]
1) GitHub Pages: 압축을 푼 모든 파일(index.html, css/, js/, json/, img/)을 저장소 루트에 올리고
   Settings > Pages에서 main 브랜치 root(/)를 선택하면 바로 작동합니다.
2) 로컬 테스트:
   - npx serve .
   - python3 -m http.server 8000
   - 또는 VS Code Live Server 확장에서 index.html 실행
