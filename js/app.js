(function () {
  'use strict';

  const LUNAR_MIN_YEAR = 1000;
  const LUNAR_MAX_YEAR = 2050;
  const PANEL_ORDER_KEY = 'chrono_atlas_panel_order_v1';
  const DEFAULT_PANEL_ORDER = ['lunar', 'archaic', 'dynasties'];
  const NOTES_STORAGE_KEY = 'east_asia_static_archival_notes_v2';
  const THEME_STORAGE_KEY = 'east_asia_static_theme';

  const WEEKDAYS_KO = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
  const HIJRI_MONTHS_KO = [
    '무하람 (Muharram)',
    '사파르 (Safar)',
    '라비 알 아왈 (Rabi al-Awwal)',
    '라비 알 타니 (Rabi al-Thani)',
    '주마다 알 아왈 (Jumada al-Awwal)',
    '주마다 알 타니 (Jumada al-Thani)',
    '라잡 (Rajab)',
    '샤반 (Shaban)',
    '라마단 (Ramadan)',
    '샤왈 (Shawwal)',
    '두 알 카다 (Dhu al-Qadah)',
    '두 알 히자 (Dhu al-Hijjah)',
  ];

  const COUNTRY_META = {
    korea: {name: '한국', flag: './img/flag-kr.svg'},
    china: {name: '중국', flag: './img/flag-cn.svg'},
    japan: {name: '일본', flag: './img/flag-jp.svg'},
    vietnam: {name: '베트남', flag: './img/flag-vn.svg'},
  };

  const STARTER_NOTES = [
    {
      id: 'starter-1868',
      title: '1868년 무진년 동아시아 전환기 대조',
      year: 1868,
      isBC: false,
      ganjiKo: '무진',
      ganjiHanja: '戊辰',
      summaryBadge: '조선 고종 5년 · 청 동치 7년 · 일본 메이지 원년',
      category: '왕조실록',
      content: '조선 고종 5년(흥선대원군 집권기), 청 동치 7년, 일본 게이오 4년에서 메이지 원년으로 개원된 동아시아 근대 전환기 기록입니다.',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
    {
      id: 'starter-1712',
      title: '1712년 임진년 백두산정계비 연호 대조',
      year: 1712,
      isBC: false,
      ganjiKo: '임진',
      ganjiHanja: '壬辰',
      summaryBadge: '조선 숙종 38년 · 청 강희 51년 · 일본 쇼토쿠 2년',
      category: '금석문·고문서',
      content: '백두산정계비 건립 연도. 조선 숙종 38년, 청 강희 51년, 일본 쇼토쿠(正德) 2년, 베트남 빈틴(永盛) 8년.',
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  ];

  const STATE = {
    astroYear: 1868,
    yearUnit: 'ad', // 'ad' | 'dangi' | 'bulgi'
    month: 1,
    day: 1,

    // Lunar converter state
    lunarDirection: 'solar-to-lunar', // 'solar-to-lunar' | 'lunar-to-solar'
    lunarYear: 1868,
    lunarMonth: 1,
    lunarDay: 1,
    lunarIsLeap: false,
    lunarManualOpen: false,
    almanacTab: 'all',

    // Reorderable panel order
    panelOrder: DEFAULT_PANEL_ORDER.slice(),
    draggedPanelId: null,

    // JSON data loaded via fetch()
    manifest: null,
    sexagenary: null,
    korea: [],
    china: [],
    japan: [],
    japanShoguns: [],
    vietnam: [],
    eventsByYear: {},
    eraFallbacks: [],
    postEpochAnchors: [],
    solarTermDefs: [],
    solarTermsCache: new Map(),
    searchIndex: [],

    // Extras modal state
    extrasOpen: false,
    extrasTab: 'timeline',
    timelineStart: 1801,
    reverseMode: 'japan',
    notes: [],
    lastSummaryBadge: '',
    toastTimer: null,
  };

  /* =========================================================================
   * MATH & DATE UTILITIES
   * ========================================================================= */
  function mod(n, m) {
    return ((n % m) + m) % m;
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function setText(id, value) {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  function toAstroYear(year, isBC) {
    const safe = Math.max(1, Math.floor(Math.abs(year)));
    return isBC ? 1 - safe : safe;
  }

  function fromAstroYear(astroYear) {
    if (astroYear <= 0) return {year: 1 - astroYear, isBC: true};
    return {year: astroYear, isBC: false};
  }

  function formatHistoricalYear(astroYear) {
    const h = fromAstroYear(astroYear);
    return h.isBC ? '기원전 ' + h.year + '년' : '서기 ' + h.year + '년';
  }

  function formatTableYear(astroYear) {
    if (astroYear >= 2150) return '현재';
    const h = fromAstroYear(astroYear);
    return h.isBC ? 'BC ' + h.year : String(h.year);
  }

  function getGanjiForAstroYear(astroYear) {
    const idx = mod(astroYear - 4, 60);
    return STATE.sexagenary.cycle[idx];
  }

  function getDayGanjiFromJdn(jdn) {
    return STATE.sexagenary.cycle[mod(Math.floor(jdn) + 49, 60)];
  }

  function isGregorianLeapYear(y) {
    return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  }

  function isJulianLeapYear(y) {
    return y % 4 === 0;
  }

  function getDaysInMonth(astroYear, month, julian) {
    const leap = julian ? isJulianLeapYear(astroYear) : isGregorianLeapYear(astroYear);
    const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
    return days[Math.max(0, Math.min(11, month - 1))];
  }

  function gregorianToJdn(astroYear, month, day) {
    const a = Math.floor((14 - month) / 12);
    const y = astroYear + 4800 - a;
    const m = month + 12 * a - 3;
    return (
      day +
      Math.floor((153 * m + 2) / 5) +
      365 * y +
      Math.floor(y / 4) -
      Math.floor(y / 100) +
      Math.floor(y / 400) -
      32045
    );
  }

  function julianToJdn(astroYear, month, day) {
    const a = Math.floor((14 - month) / 12);
    const y = astroYear + 4800 - a;
    const m = month + 12 * a - 3;
    return day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - 32083;
  }

  function historicalDateToJdn(astroYear, month, day) {
    const isBefore =
      astroYear < 1582 || (astroYear === 1582 && (month < 10 || (month === 10 && day < 15)));
    return isBefore ? julianToJdn(astroYear, month, day) : gregorianToJdn(astroYear, month, day);
  }

  function jdnToJulian(jdn) {
    const c = jdn + 32082;
    const d = Math.floor((4 * c + 3) / 1461);
    const e = c - Math.floor((1461 * d) / 4);
    const m = Math.floor((5 * e + 2) / 153);
    const day = e - Math.floor((153 * m + 2) / 5) + 1;
    const month = m + 3 - 12 * Math.floor(m / 10);
    const astroYear = d - 4800 + Math.floor(m / 10);
    return {astroYear, month, day};
  }

  function jdnToHistoricalDate(jdn) {
    if (jdn < 2299161) {
      const j = jdnToJulian(jdn);
      return {year: j.astroYear, month: j.month, day: j.day};
    }
    const a = jdn + 32044;
    const b = Math.floor((4 * a + 3) / 146097);
    const c = a - Math.floor((146097 * b) / 4);
    const d = Math.floor((4 * c + 3) / 1461);
    const e = c - Math.floor((1461 * d) / 4);
    const m = Math.floor((5 * e + 2) / 153);
    const day = e - Math.floor((153 * m + 2) / 5) + 1;
    const month = m + 3 - 12 * Math.floor(m / 10);
    const year = 100 * b + d - 4800 + Math.floor(m / 10);
    return {year, month, day};
  }

  function jdnToWeekday(jdn) {
    return WEEKDAYS_KO[mod(jdn + 1, 7)];
  }

  function toRomanNumeral(year, isBC) {
    const absYear = Math.floor(Math.abs(year));
    if (absYear <= 0 || absYear >= 4000) {
      return isBC ? absYear + ' a.C.n.' : String(absYear);
    }
    const map = [
      [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
      [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
      [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
    ];
    let rem = absYear;
    let out = '';
    for (const [val, sym] of map) {
      while (rem >= val) {
        out += sym;
        rem -= val;
      }
    }
    return isBC ? out + ' a.C.n.' : out;
  }

  /* =========================================================================
   * HIJRI & HEBREW WORLD CALENDARS
   * ========================================================================= */
  function jdnToHijri(jdn) {
    if (jdn < 1948440) return null;
    const l = jdn - 1948440 + 10632;
    const n = Math.floor((l - 1) / 10631);
    const l2 = l - 10631 * n + 354;
    const j =
      Math.floor((10985 - l2) / 5316) * Math.floor((50 * l2) / 17719) +
      Math.floor(l2 / 5670) * Math.floor((43 * l2) / 15238);
    const l3 =
      l2 -
      Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
      Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
      29;
    const month = Math.floor((24 * l3) / 709);
    const day = l3 - Math.floor((709 * month) / 24);
    const year = 30 * n + j - 30;
    return {year, month, day};
  }

  const HEBREW_EPOCH = 347996;
  function isHebrewLeapYear(hYear) {
    return mod(7 * hYear + 1, 19) < 7;
  }
  function hebrewMonthsInYear(hYear) {
    return isHebrewLeapYear(hYear) ? 13 : 12;
  }
  function hebrewDelay1(hYear) {
    const months = Math.floor((235 * hYear - 234) / 19);
    const parts = 12084 + 13753 * months;
    let day = months * 29 + Math.floor(parts / 25920);
    if (mod(3 * (day + 1), 7) < 3) day += 1;
    return day;
  }
  function hebrewDelay2(hYear) {
    const last = hebrewDelay1(hYear - 1);
    const present = hebrewDelay1(hYear);
    const next = hebrewDelay1(hYear + 1);
    if (next - present === 356) return 2;
    if (present - last === 382) return 1;
    return 0;
  }
  function hebrewNewYearJdn(hYear) {
    return HEBREW_EPOCH + hebrewDelay1(hYear) + hebrewDelay2(hYear);
  }
  function hebrewYearDays(hYear) {
    return hebrewNewYearJdn(hYear + 1) - hebrewNewYearJdn(hYear);
  }
  function hebrewMonthDays(hYear, month) {
    if (month === 2 || month === 4 || month === 6 || month === 10 || month === 13) return 29;
    if (month === 12 && !isHebrewLeapYear(hYear)) return 29;
    const daysInYr = hebrewYearDays(hYear);
    if (month === 8 && daysInYr % 10 !== 5) return 29;
    if (month === 9 && daysInYr % 10 === 3) return 29;
    return 30;
  }
  function hebrewToJdn(hYear, month, day) {
    let jdn = hebrewNewYearJdn(hYear) + day - 1;
    if (month < 7) {
      const totalMonths = hebrewMonthsInYear(hYear);
      for (let m = 7; m <= totalMonths; m++) jdn += hebrewMonthDays(hYear, m);
      for (let m = 1; m < month; m++) jdn += hebrewMonthDays(hYear, m);
    } else {
      for (let m = 7; m < month; m++) jdn += hebrewMonthDays(hYear, m);
    }
    return jdn;
  }
  function jdnToHebrew(jdn) {
    if (jdn < HEBREW_EPOCH) return null;
    let hYear = Math.floor(((jdn - HEBREW_EPOCH) * 98496) / 35975351) + 1;
    while (hebrewNewYearJdn(hYear + 1) <= jdn) hYear += 1;
    while (hebrewNewYearJdn(hYear) > jdn) hYear -= 1;
    const startMonth = jdn < hebrewToJdn(hYear, 1, 1) ? 7 : 1;
    const totalMonths = hebrewMonthsInYear(hYear);
    let month = startMonth;
    if (startMonth === 7) {
      while (month < totalMonths && jdn > hebrewToJdn(hYear, month, hebrewMonthDays(hYear, month))) month += 1;
    } else {
      while (month < 6 && jdn > hebrewToJdn(hYear, month, hebrewMonthDays(hYear, month))) month += 1;
    }
    const day = jdn - hebrewToJdn(hYear, month, 1) + 1;
    const isLeap = isHebrewLeapYear(hYear);
    const names = {
      1: '니산 (Nisan)', 2: '이야르 (Iyar)', 3: '시반 (Sivan)', 4: '탐무즈 (Tammuz)',
      5: '아브 (Av)', 6: '엘룰 (Elul)', 7: '티슈리 (Tishrei)', 8: '헤슈반 (Heshvan)',
      9: '키슬레브 (Kislev)', 10: '테베트 (Tevet)', 11: '슈바트 (Shevat)',
      12: isLeap ? '아다르 I (Adar I)' : '아다르 (Adar)', 13: '아다르 II (Adar II)',
    };
    return {year: hYear, monthName: names[month] || month + '월', day};
  }

  function computeWesternCalendar() {
    const astroYear = STATE.astroYear;
    const hist = fromAstroYear(astroYear);
    const month = Math.max(1, Math.min(12, STATE.month));
    const isBeforeReform =
      astroYear < 1582 || (astroYear === 1582 && (month < 10 || (month === 10 && STATE.day < 15)));
    const maxDay = getDaysInMonth(astroYear, month, isBeforeReform);
    const day = Math.max(1, Math.min(maxDay, STATE.day));
    STATE.day = day;

    const gregorianJdn = gregorianToJdn(astroYear, month, day);
    const julianDirectJdn = julianToJdn(astroYear, month, day);
    const activeJdn = isBeforeReform ? julianDirectJdn : gregorianJdn;
    const julianDiffDays = julianDirectJdn - gregorianJdn;
    const julianEquiv = jdnToJulian(activeJdn);
    const julianHist = fromAstroYear(julianEquiv.astroYear);
    const julianFormatted =
      (julianHist.isBC ? 'BC ' : '') +
      julianHist.year +
      '년 ' +
      julianEquiv.month +
      '월 ' +
      julianEquiv.day +
      '일';

    const jan1Jdn = isBeforeReform ? julianToJdn(astroYear, 1, 1) : gregorianToJdn(astroYear, 1, 1);
    const dec31Jdn = isBeforeReform ? julianToJdn(astroYear, 12, 31) : gregorianToJdn(astroYear, 12, 31);
    const hijriStart = jdnToHijri(jan1Jdn);
    const hijriEnd = jdnToHijri(dec31Jdn);
    const hijri = jdnToHijri(activeJdn);
    const hebrewStart = jdnToHebrew(jan1Jdn);
    const hebrewEnd = jdnToHebrew(dec31Jdn);
    const hebrew = jdnToHebrew(activeJdn);

    let hijriRange = '히즈라 기원 이전 (서기 622년 개시)';
    if (hijriStart && hijriEnd) {
      hijriRange = hijriStart.year === hijriEnd.year ? 'AH ' + hijriStart.year + '년' : 'AH ' + hijriStart.year + '~' + hijriEnd.year + '년';
    } else if (hijriEnd) {
      hijriRange = 'AH 1년 (622년 7월 16일 기원)';
    }

    let hebrewRange = '히브리력 기원 이전 (BC 3761년 개시)';
    if (hebrewStart && hebrewEnd) {
      hebrewRange = hebrewStart.year === hebrewEnd.year ? 'AM ' + hebrewStart.year + '년' : 'AM ' + hebrewStart.year + '~' + hebrewEnd.year + '년';
    }

    return {
      astroYear,
      year: hist.year,
      isBC: hist.isBC,
      month,
      day,
      maxDay,
      isBeforeReform,
      activeJdn,
      selectedWeekday: jdnToWeekday(activeJdn),
      jan1Weekday: jdnToWeekday(jan1Jdn),
      dayGanji: getDayGanjiFromJdn(activeJdn),
      romanNumeral: toRomanNumeral(hist.year, hist.isBC),
      gregorianLeap: isGregorianLeapYear(astroYear),
      julianLeap: isJulianLeapYear(astroYear),
      julianFormatted,
      julianDiffDays,
      hijriExactDate: hijri
        ? 'AH ' + hijri.year + '년 ' + (HIJRI_MONTHS_KO[hijri.month - 1] || hijri.month + '월') + ' ' + hijri.day + '일'
        : '히즈라 기원 이전 (서기 622년 개시)',
      hijriRange,
      hebrewExactDate: hebrew
        ? 'AM ' + hebrew.year + '년 ' + hebrew.monthName + ' ' + hebrew.day + '일'
        : '히브리력 기원 이전',
      hebrewRange,
      dangi: astroYear + 2333,
      bulgi: astroYear + 544,
      bulgiTheravada: astroYear + 543,
    };
  }

  /* =========================================================================
   * KOREAN LUNAR CALENDAR & ASTRONOMICAL 24 SOLAR TERMS (AD 1000..2050)
   * ========================================================================= */
  function createLunarLib() {
    if (typeof window !== 'undefined' && typeof window.KoreanLunarCalendar === 'function') {
      return new window.KoreanLunarCalendar();
    }
    return null;
  }

  function getLeapMonthForLunarYear(lunarYear) {
    if (lunarYear < LUNAR_MIN_YEAR || lunarYear > LUNAR_MAX_YEAR) return null;
    const cal = createLunarLib();
    if (!cal) return null;
    for (let m = 1; m <= 12; m++) {
      if (cal.setLunarDate(lunarYear, m, 1, true)) return m;
    }
    return null;
  }

  function getLunarMonthDays(lunarYear, lunarMonth, isLeap) {
    if (lunarYear < LUNAR_MIN_YEAR || lunarYear > LUNAR_MAX_YEAR) return 29;
    const cal = createLunarLib();
    if (!cal) return 29;
    return cal.setLunarDate(lunarYear, lunarMonth, 30, Boolean(isLeap)) ? 30 : 29;
  }

  function getSolarMonthMaxDay(solarYear, solarMonth) {
    const isBefore = solarYear < 1582 || (solarYear === 1582 && solarMonth < 10);
    return getDaysInMonth(solarYear, solarMonth, isBefore);
  }

  function buildLunarResultFromCal(cal) {
    const solarRaw = cal.getSolarCalendar();
    const lunarRaw = cal.getLunarCalendar();
    const solar = {year: solarRaw.year, month: solarRaw.month, day: solarRaw.day};
    const lunar = {
      year: lunarRaw.year,
      month: lunarRaw.month,
      day: lunarRaw.day,
      isLeapMonth: Boolean(lunarRaw.intercalation),
    };
    const jdn = historicalDateToJdn(solar.year, solar.month, solar.day);
    const dayGanji = getDayGanjiFromJdn(jdn);
    const lunarYearGanji = getGanjiForAstroYear(lunar.year);
    const leapMonthInLunarYear = getLeapMonthForLunarYear(lunar.year);
    const lunarMonthDays = getLunarMonthDays(lunar.year, lunar.month, lunar.isLeapMonth);

    return {
      valid: true,
      solar,
      lunar,
      jdn,
      weekday: jdnToWeekday(jdn),
      dayGanjiKo: dayGanji.ko + '일',
      dayGanjiHanja: dayGanji.hanja + '日',
      lunarYearGanjiKo: lunarYearGanji.ko + '년',
      lunarYearGanjiHanja: lunarYearGanji.hanja + '年',
      zodiacTitle: lunarYearGanji.symbolTitle + '띠',
      leapMonthInLunarYear,
      lunarMonthDays,
    };
  }

  function convertSolarToLunar(year, month, day) {
    if (year < LUNAR_MIN_YEAR || year > LUNAR_MAX_YEAR) {
      return {valid: false, error: '음양력 변환은 서기 1000년 ~ 2050년 범위를 지원합니다.'};
    }
    if (year === 1582 && month === 10 && day >= 5 && day <= 14) {
      return {valid: false, error: '1582년 10월 5일~14일은 그레고리력 개혁으로 존재하지 않는 날짜입니다.'};
    }
    const cal = createLunarLib();
    if (!cal) return {valid: false, error: '음력 라이브러리를 불러오지 못했습니다.'};
    if (!cal.setSolarDate(year, month, day)) {
      return {valid: false, error: '유효한 양력 날짜를 선택해 주세요 (1000-02-13 ~ 2050-12-31).'};
    }
    return buildLunarResultFromCal(cal);
  }

  function convertLunarToSolar(year, month, day, isLeap) {
    if (year < LUNAR_MIN_YEAR || year > LUNAR_MAX_YEAR) {
      return {valid: false, error: '음양력 변환은 서기 1000년 ~ 2050년 범위를 지원합니다.'};
    }
    const leapMonth = getLeapMonthForLunarYear(year);
    if (isLeap && leapMonth !== month) {
      return {
        valid: false,
        error: leapMonth !== null ? year + '년의 윤달은 윤' + leapMonth + '월입니다.' : year + '년은 윤달이 없는 평년입니다.',
      };
    }
    const cal = createLunarLib();
    if (!cal) return {valid: false, error: '음력 라이브러리를 불러오지 못했습니다.'};
    if (!cal.setLunarDate(year, month, day, Boolean(isLeap))) {
      return {valid: false, error: '유효한 음력 날짜를 선택해 주세요 (음력 1000-01-01 ~ 2050-11-18).'};
    }
    return buildLunarResultFromCal(cal);
  }

  // Jean Meeus Ch. 25 solar longitude for 24 Solar Terms
  const DEG2RAD = Math.PI / 180;
  function normalizeDeg360(deg) {
    const m = deg % 360;
    return m < 0 ? m + 360 : m;
  }
  function signedAngleDiff(actual, target) {
    let diff = normalizeDeg360(actual) - normalizeDeg360(target);
    if (diff > 180) diff -= 360;
    if (diff < -180) diff += 360;
    return diff;
  }
  function apparentSolarLongitudeDeg(jde) {
    const T = (jde - 2451545.0) / 36525.0;
    const T2 = T * T;
    const T3 = T2 * T;
    const L0 = normalizeDeg360(280.46646 + 36000.76983 * T + 0.0003032 * T2);
    const M = normalizeDeg360(357.52911 + 35999.05029 * T - 0.0001537 * T2);
    const Mrad = M * DEG2RAD;
    const C =
      (1.914602 - 0.004817 * T - 0.000014 * T2) * Math.sin(Mrad) +
      (0.019993 - 0.000101 * T) * Math.sin(2 * Mrad) +
      0.000289 * Math.sin(3 * Mrad);
    const trueLong = L0 + C;
    const omega = 125.04 - 1934.136 * T + 0.00207 * T2 + T3 / 450000;
    return normalizeDeg360(trueLong - 0.00569 - 0.00478 * Math.sin(omega * DEG2RAD));
  }
  function estimateDeltaTSeconds(year) {
    if (year >= 2005 && year <= 2050) {
      const t = year - 2000;
      return 62.92 + 0.32217 * t + 0.005589 * t * t;
    }
    if (year >= 1986 && year < 2005) {
      const t = year - 2000;
      return 63.86 + 0.3345 * t - 0.060374 * t * t;
    }
    if (year >= 1900 && year < 1986) {
      const t = (year - 1900) / 100;
      return -2.79 + 149.41 * t - 59.89 * t * t;
    }
    if (year >= 1600 && year < 1900) {
      const u = (year - 1820) / 100;
      return 12 + 25 * u * u;
    }
    const u = (year - 1820) / 100;
    return -20 + 32 * u * u;
  }
  function findSolarTermJde(year, termIndex, targetLongitude) {
    const approxDayOfYear = 5 + termIndex * 15.2184;
    const jan1Jdn = historicalDateToJdn(year, 1, 1);
    const julianShift = year < 1582 ? Math.round((year - 1582) * 0.0078) - 10 : 0;
    let jde = jan1Jdn - 0.5 + approxDayOfYear + julianShift;
    for (let iter = 0; iter < 10; iter++) {
      const lon = apparentSolarLongitudeDeg(jde);
      const diff = signedAngleDiff(lon, targetLongitude);
      if (Math.abs(diff) < 1e-6) break;
      jde -= diff / 0.985647;
    }
    return jde;
  }

  function getSolarTermsForYear(year) {
    if (STATE.solarTermsCache.has(year)) return STATE.solarTermsCache.get(year);
    const deltaTDays = estimateDeltaTSeconds(year) / 86400;
    const kstOffsetDays = 9 / 24;
    const terms = STATE.solarTermDefs.map((def) => {
      const jde = findSolarTermJde(year, def.index, def.longitude);
      const jdUtc = jde - deltaTDays;
      const localContinuous = jdUtc + 0.5 + kstOffsetDays;
      const jdn = Math.floor(localContinuous);
      const totalMinutes = Math.min(1439, Math.max(0, Math.round((localContinuous - jdn) * 1440)));
      const kstHour = Math.floor(totalMinutes / 60);
      const kstMinute = totalMinutes % 60;
      const kstTimeLabel = String(kstHour).padStart(2, '0') + ':' + String(kstMinute).padStart(2, '0');
      const solar = jdnToHistoricalDate(jdn);
      let lunarLabel = '—';
      if (solar.year >= LUNAR_MIN_YEAR && solar.year <= LUNAR_MAX_YEAR) {
        const conv = convertSolarToLunar(solar.year, solar.month, solar.day);
        if (conv.valid) {
          lunarLabel = '음 ' + (conv.lunar.isLeapMonth ? '윤' : '') + conv.lunar.month + '.' + conv.lunar.day;
        }
      }
      return Object.assign({}, def, {solar, kstTimeLabel, jdn, lunarLabel});
    });
    STATE.solarTermsCache.set(year, terms);
    return terms;
  }

  function findNthGyeongDay(startJdn, nth, inclusiveStart) {
    let cursor = inclusiveStart ? startJdn : startJdn + 1;
    let found = 0;
    while (found < nth) {
      const g = getDayGanjiFromJdn(cursor);
      if (g.stem.index === 6) {
        found++;
        if (found === nth) return cursor;
      }
      cursor++;
    }
    return cursor;
  }

  function getFarmingSpecialDaysForYear(year) {
    const prevTerms = getSolarTermsForYear(year - 1);
    const currTerms = getSolarTermsForYear(year);
    if (!prevTerms.length || !currTerms.length) return [];
    const items = [
      {name: '한식', hanja: '寒食', category: '잡절', jdn: prevTerms[23].jdn + 105, note: '동지 후 105일째 · 성묘·식수·봄 농사 시작 기준일'},
      {name: '초복', hanja: '初伏', category: '삼복', jdn: findNthGyeongDay(currTerms[11].jdn, 3, false), note: '하지 후 셋째 경일(庚日) · 삼복 더위의 시작'},
      {name: '중복', hanja: '中伏', category: '삼복', jdn: findNthGyeongDay(currTerms[11].jdn, 4, false), note: '하지 후 넷째 경일(庚日) · 한여름 복더위 절정기'},
      {name: '말복', hanja: '末伏', category: '삼복', jdn: findNthGyeongDay(currTerms[14].jdn, 1, true), note: '입추 후 첫째 경일(庚日) · 삼복의 끝'},
    ];
    return items.map((item) => {
      const solar = jdnToHistoricalDate(item.jdn);
      let lunarLabel = '—';
      if (solar.year >= LUNAR_MIN_YEAR && solar.year <= LUNAR_MAX_YEAR) {
        const conv = convertSolarToLunar(solar.year, solar.month, solar.day);
        if (conv.valid) {
          lunarLabel = '음력 ' + (conv.lunar.isLeapMonth ? '윤' : '') + conv.lunar.month + '월 ' + conv.lunar.day + '일';
        }
      }
      return Object.assign({}, item, {solar, lunarLabel});
    });
  }

  function formatTraditionalNongliDay(lunarDay, monthTotalDays) {
    const nativePrefix = {
      1: '초하루(初一)', 2: '초이틀(初二)', 3: '초사흘(初三)', 4: '초나흘(初四)', 5: '초닷새(初五)',
      6: '초엿새(初六)', 7: '초이레(初七)', 8: '초여드레(初八)', 9: '초아흐레(初九)', 10: '초열흘(初十)',
      15: '보름(十五)', 20: '스무날(二十)',
    };
    if (lunarDay === monthTotalDays) return '그믐(' + (lunarDay === 30 ? '三十' : '廿九') + ')';
    if (nativePrefix[lunarDay]) return nativePrefix[lunarDay];
    const cnNums = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
    if (lunarDay > 10 && lunarDay < 20) return lunarDay + '일(十' + cnNums[lunarDay - 10] + ')';
    if (lunarDay > 20 && lunarDay < 30) return lunarDay + '일(廿' + cnNums[lunarDay - 20] + ')';
    return lunarDay + '일';
  }

  function getLunarPhaseLabel(lunarDay, monthTotalDays) {
    if (lunarDay === 1) return '삭(朔 · 합삭/그믐달)';
    if (lunarDay >= 2 && lunarDay <= 6) return '초승달(新月)';
    if (lunarDay >= 7 && lunarDay <= 9) return '상현달(上弦)';
    if (lunarDay >= 10 && lunarDay <= 13) return '차오르는 달';
    if (lunarDay >= 14 && lunarDay <= 16) return '망(望 · 보름달)';
    if (lunarDay >= 17 && lunarDay <= 21) return '기우는 달';
    if (lunarDay >= 22 && lunarDay <= 24) return '하현달(下弦)';
    if (lunarDay === monthTotalDays) return '회(晦 · 그믐)';
    return '그믐달(殘月)';
  }

  function getSolarTermContext(solar, lunar, lunarMonthDays) {
    if (!STATE.solarTermDefs.length) return null;
    const targetJdn = historicalDateToJdn(solar.year, solar.month, solar.day);
    const prevTerms = getSolarTermsForYear(solar.year - 1);
    const currTerms = getSolarTermsForYear(solar.year);
    const nextTerms = getSolarTermsForYear(solar.year + 1);
    const timeline = [prevTerms[23]].concat(currTerms, [nextTerms[0]]);
    let currentTerm = timeline[0];
    let nextTerm = timeline[1];
    for (let i = 0; i < timeline.length - 1; i++) {
      if (targetJdn >= timeline[i].jdn && targetJdn < timeline[i + 1].jdn) {
        currentTerm = timeline[i];
        nextTerm = timeline[i + 1];
        break;
      }
    }
    const daysSince = Math.max(0, targetJdn - currentTerm.jdn);
    const daysUntil = Math.max(1, nextTerm.jdn - targetJdn);
    const houIdx = daysSince < 5 ? 0 : daysSince < 10 ? 1 : 2;
    const houPrefix = houIdx === 0 ? '초후(初候)' : houIdx === 1 ? '차후(次候)' : '말후(末候)';
    const specialDays = getFarmingSpecialDaysForYear(solar.year);
    const matchingSpecial = specialDays.find((d) => d.jdn === targetJdn) || null;
    return {
      currentTerm,
      nextTerm,
      daysSince,
      daysUntil,
      isExactDay: daysSince === 0,
      houLabel: houPrefix + ' · ' + (currentTerm.threeHou ? currentTerm.threeHou[houIdx] : ''),
      nongliMonthLabel: currentTerm.monthBranchKo + '(' + currentTerm.monthBranchHanja + ') · ' + currentTerm.wolryeong,
      nongliDayTraditional: formatTraditionalNongliDay(lunar.day, lunarMonthDays),
      lunarPhaseLabel: getLunarPhaseLabel(lunar.day, lunarMonthDays),
      matchingSpecial,
    };
  }

  /* =========================================================================
   * DYNASTY RESOLUTION
   * ========================================================================= */
  function resolveCountryEntries(list, astroYear) {
    return list.filter((e) => astroYear >= e.startAstroYear && astroYear <= e.endAstroYear);
  }

  function isGroupedRulerLabel(ruler) {
    return (
      ruler.includes('~') ||
      ruler.includes('·') ||
      ruler.includes('계통') ||
      ruler.includes('연맹') ||
      ruler.includes('분립기') ||
      ruler.includes('통치기') ||
      ruler.includes('지배기') ||
      ruler.includes('도시국가') ||
      ruler.includes('항쟁기') ||
      ruler.includes('이전') ||
      ruler.includes('이후')
    );
  }

  function computeReignInfo(entry, astroYear) {
    const startNum = typeof entry.startYearNumber === 'number' ? entry.startYearNumber : 1;
    const reignYear = astroYear - entry.startAstroYear + startNum;
    const reignLabel = reignYear === 1 ? '원년' : reignYear + '년';
    const hasValidEraNum =
      Boolean(entry.eraName) && !entry.eraName.includes('~') && !entry.eraName.includes('·');
    const hideNumericReign = isGroupedRulerLabel(entry.ruler);
    return {
      reignYear,
      reignLabel,
      hasValidEraNum,
      showReignCount: entry.eraName ? hasValidEraNum : !hideNumericReign,
    };
  }

  function isSequentialTransition(lines) {
    if (lines.length < 2) return false;
    const distinct = new Set(lines.map((l) => l.dynasty));
    if (distinct.size === 1) return true;
    if (lines.length === 2) {
      const pair = lines.map((l) => l.dynasty).join('|');
      const concurrent = ['신라|고구려', '신라|백제', '고구려|백제', '통일신라|발해', '후 레 왕조|막 왕조', '남송|금', '북송|요', '위|촉한'];
      return !concurrent.some((cp) => pair.includes(cp));
    }
    return false;
  }

  function getShogunNote(astroYear) {
    const match = STATE.japanShoguns.find((s) => astroYear >= s.start && astroYear <= s.end);
    return match ? match.label : '';
  }

  /* =========================================================================
   * BOOTSTRAP & FETCH JSON DATASETS
   * ========================================================================= */
  async function fetchJson(relPath) {
    const res = await fetch(relPath);
    if (!res.ok) throw new Error('HTTP ' + res.status + ' (' + relPath + ')');
    return res.json();
  }

  async function bootstrap() {
    initTheme();
    STATE.panelOrder = loadPanelOrder();
    applyPanelOrderToDom();

    try {
      const [
        manifest,
        sexagenary,
        korea,
        china,
        japanData,
        vietnam,
        eventsData,
        postEpochAnchors,
        solarTermsData,
      ] = await Promise.all([
        fetchJson('./json/manifest.json'),
        fetchJson('./json/sexagenary.json'),
        fetchJson('./json/korea-dynasties.json'),
        fetchJson('./json/china-dynasties.json'),
        fetchJson('./json/japan-dynasties.json'),
        fetchJson('./json/vietnam-dynasties.json'),
        fetchJson('./json/historical-events.json'),
        fetchJson('./json/post-epoch-anchors.json'),
        fetchJson('./json/solar-terms.json'),
      ]);

      STATE.manifest = manifest;
      STATE.sexagenary = sexagenary;
      STATE.korea = korea;
      STATE.china = china;
      STATE.japan = japanData.dynasties || [];
      STATE.japanShoguns = japanData.shoguns || [];
      STATE.vietnam = vietnam;
      STATE.eventsByYear = eventsData.byAstroYear || {};
      STATE.eraFallbacks = eventsData.eraFallbacks || [];
      STATE.postEpochAnchors = postEpochAnchors || [];
      STATE.solarTermDefs = solarTermsData || [];

      buildSearchIndex();
      populateGanjiSelect();
      renderManifestList();
      bindEvents();
      renderAll();
      runPostEpochParse();

      setText(
        'footer-stats',
        '내장 데이터 ' +
          (STATE.korea.length + STATE.china.length + STATE.japan.length + STATE.vietnam.length) +
          '개 왕조 · 24절기 · ' +
          Object.keys(STATE.eventsByYear).length +
          '개 정밀 사건 연도'
      );
    } catch (err) {
      const banner = document.getElementById('fetch-error-banner');
      if (banner) banner.classList.remove('hidden');
      const container = document.getElementById('dynasty-table-container');
      if (container) {
        container.innerHTML =
          '<div class="empty-cell">JSON 데이터 로드 실패: 로컬 웹 서버 또는 GitHub Pages에서 index.html을 열어주세요.</div>';
      }
      console.error('[Chronology Static App] Fetch error:', err);
    }
  }

  function buildSearchIndex() {
    const items = [];
    for (const item of STATE.sexagenary.cycle) {
      items.push({
        kind: 'ganji',
        ganjiIndex: item.index,
        label: item.ko + '년 (' + item.hanja + ') · ' + item.archaicKo + '(' + item.archaicHanja + ')',
        sub: item.symbolTitle + ' · ' + item.nayinKo,
        searchText: [item.ko, item.hanja, item.archaicKo, item.archaicHanja, item.symbolTitle, item.nayinKo]
          .join(' ')
          .toLowerCase(),
      });
    }

    const addDynasties = (list, countryLabel) => {
      for (const d of list) {
        const label = d.eraName
          ? d.dynasty + ' ' + d.ruler + ' · ' + d.eraName + (d.eraHanja ? '(' + d.eraHanja + ')' : '')
          : d.dynasty + ' ' + d.ruler + (d.rulerHanja ? '(' + d.rulerHanja + ')' : '');
        items.push({
          kind: 'dynasty',
          astroYear: d.startAstroYear,
          label,
          sub: countryLabel + ' · ' + formatTableYear(d.startAstroYear) + '~' + formatTableYear(d.endAstroYear),
          searchText: [d.dynasty, d.dynastyHanja || '', d.ruler, d.rulerHanja || '', d.eraName || '', d.eraHanja || '', countryLabel]
            .join(' ')
            .toLowerCase(),
        });
      }
    };

    addDynasties(STATE.korea, '한국');
    addDynasties(STATE.china, '중국');
    addDynasties(STATE.japan, '일본');
    addDynasties(STATE.vietnam, '베트남');
    STATE.searchIndex = items;
  }

  function populateGanjiSelect() {
    const sel = document.getElementById('ganji-select');
    if (!sel || !STATE.sexagenary) return;
    sel.innerHTML = STATE.sexagenary.cycle
      .map((g) => '<option value="' + g.index + '">' + g.ko + ' (' + g.hanja + ')</option>')
      .join('');
  }

  /* =========================================================================
   * TOP BAR & HERO RENDERING
   * ========================================================================= */
  function getDisplayYearForUnit(astroYear, unit) {
    if (unit === 'dangi') return astroYear + 2333;
    if (unit === 'bulgi') return astroYear + 544;
    return fromAstroYear(astroYear).year;
  }

  function renderControlsAndHero() {
    const astro = STATE.astroYear;
    const hist = fromAstroYear(astro);
    const ganji = getGanjiForAstroYear(astro);

    // Unit toggle buttons
    document.querySelectorAll('.unit-btn[data-unit]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-unit') === STATE.yearUnit);
    });

    // Era BC/AD single button
    const eraBtn = document.getElementById('btn-era-toggle');
    if (eraBtn) {
      eraBtn.classList.toggle('hidden', STATE.yearUnit !== 'ad');
      eraBtn.textContent = hist.isBC ? 'BC' : 'AD';
    }

    // Year input
    const yearInput = document.getElementById('year-input');
    if (yearInput) {
      yearInput.value = String(getDisplayYearForUnit(astro, STATE.yearUnit));
    }

    // 60-ganji dropdown
    const ganjiSel = document.getElementById('ganji-select');
    if (ganjiSel) ganjiSel.value = String(ganji.index);

    // Same-ganji year ribbon (7 nearby cycle years centered around active astroYear)
    setText('ganji-ribbon-label', ganji.ko + '년(' + ganji.hanja + ')');
    const ribbon = document.getElementById('ganji-year-ribbon');
    if (ribbon) {
      const years = [];
      for (let offset = -3; offset <= 3; offset++) {
        const y = astro + offset * 60;
        if (y >= -2399 && y <= 2160) years.push(y);
      }
      ribbon.innerHTML = years
        .map((y) => {
          const h = fromAstroYear(y);
          const lbl = h.isBC ? 'BC ' + h.year + '년' : h.year + '년';
          return (
            '<button type="button" class="ribbon-year-btn' +
            (y === astro ? ' active' : '') +
            '" data-ribbon-astro="' +
            y +
            '">' +
            escapeHtml(lbl) +
            '</button>'
          );
        })
        .join('');
      ribbon.querySelectorAll('[data-ribbon-astro]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const y = Number(btn.getAttribute('data-ribbon-astro'));
          if (!Number.isNaN(y)) setAstroYear(y, 1, 1);
        });
      });
    }

    // Hero Strip
    setText('hero-year-text', formatHistoricalYear(astro));
    setText('hero-ganji-text', ganji.ko + '년(' + ganji.hanja + ')');
    const dangi = astro + 2333;
    const bulgi = astro + 544;
    const dangiStr = dangi > 0 ? '단기 ' + dangi + '년' : '단기 이전';
    const bulgiStr = bulgi > 0 ? '불기 ' + bulgi + '년' : '불기 이전';
    setText('hero-eras-text', dangiStr + ' · ' + bulgiStr);
  }

  /* =========================================================================
   * PANEL 1: LUNAR <-> SOLAR CONVERTER + 24 SOLAR TERMS
   * ========================================================================= */
  function renderLunarPanel() {
    const isSyncedInRange = STATE.astroYear >= LUNAR_MIN_YEAR && STATE.astroYear <= LUNAR_MAX_YEAR;
    const oorEl = document.getElementById('lunar-out-of-range');
    const bodyEl = document.getElementById('lunar-body');

    const showBody = isSyncedInRange || STATE.lunarManualOpen;
    if (oorEl) {
      oorEl.classList.toggle('hidden', showBody);
      if (!showBody) {
        setText(
          'lunar-oor-text',
          formatHistoricalYear(STATE.astroYear) +
            '은 정밀 음양력 변환 지원 범위(서기 1000~2050년) 밖입니다. 변환기를 별도로 열어 다른 연도를 계산할 수 있습니다.'
        );
      }
    }
    if (bodyEl) bodyEl.classList.toggle('hidden', !showBody);
    if (!showBody) return;

    // Direction buttons
    const s2lBtn = document.getElementById('btn-lunar-s2l');
    const l2sBtn = document.getElementById('btn-lunar-l2s');
    if (s2lBtn) s2lBtn.classList.toggle('active', STATE.lunarDirection === 'solar-to-lunar');
    if (l2sBtn) l2sBtn.classList.toggle('active', STATE.lunarDirection === 'lunar-to-solar');

    setText('lunar-input-kind-label', STATE.lunarDirection === 'solar-to-lunar' ? '양력' : '음력');
    setText(
      'lunar-result-caption',
      STATE.lunarDirection === 'solar-to-lunar' ? '변환된 음력(農曆) 날짜' : '변환된 양력(陽曆) 날짜'
    );

    // Clamp year & leap month
    const y = Math.max(LUNAR_MIN_YEAR, Math.min(LUNAR_MAX_YEAR, STATE.lunarYear));
    STATE.lunarYear = y;
    const yearInput = document.getElementById('lunar-year-input');
    if (yearInput && document.activeElement !== yearInput) {
      yearInput.value = String(y);
    }

    const leapMonth = STATE.lunarDirection === 'lunar-to-solar' ? getLeapMonthForLunarYear(y) : null;
    if (STATE.lunarDirection === 'lunar-to-solar' && STATE.lunarIsLeap && leapMonth !== STATE.lunarMonth) {
      STATE.lunarIsLeap = false;
    }

    const leapRow = document.getElementById('lunar-leap-row');
    const leapCb = document.getElementById('lunar-leap-checkbox');
    if (leapRow) {
      leapRow.classList.toggle('hidden', STATE.lunarDirection !== 'lunar-to-solar');
    }
    if (leapCb) {
      const canLeap = leapMonth !== null && leapMonth === STATE.lunarMonth;
      leapCb.disabled = !canLeap;
      leapCb.checked = canLeap && STATE.lunarIsLeap;
      setText('lunar-leap-label', canLeap ? '윤' + leapMonth + '월 적용' : '윤달 (해당 월 없음)');
      setText(
        'lunar-leap-hint',
        leapMonth !== null ? y + '년 윤달: 윤' + leapMonth + '월' : y + '년은 윤달 없는 평년'
      );
    }

    // Month & Day selects
    const mSel = document.getElementById('lunar-month-select');
    const dSel = document.getElementById('lunar-day-select');
    if (mSel) {
      if (mSel.options.length !== 12) {
        mSel.innerHTML = Array.from({length: 12}, (_, i) => i + 1)
          .map((m) => '<option value="' + m + '">' + m + '월</option>')
          .join('');
      }
      mSel.value = String(STATE.lunarMonth);
    }

    const maxDay =
      STATE.lunarDirection === 'solar-to-lunar'
        ? getSolarMonthMaxDay(y, STATE.lunarMonth)
        : getLunarMonthDays(y, STATE.lunarMonth, STATE.lunarIsLeap && leapMonth === STATE.lunarMonth);
    const safeDay = Math.max(1, Math.min(maxDay, STATE.lunarDay));
    STATE.lunarDay = safeDay;

    if (dSel) {
      dSel.innerHTML = Array.from({length: maxDay}, (_, i) => i + 1)
        .map((d) => '<option value="' + d + '">' + d + '일</option>')
        .join('');
      dSel.value = String(safeDay);
    }

    // Compute conversion
    const conv =
      STATE.lunarDirection === 'solar-to-lunar'
        ? convertSolarToLunar(y, STATE.lunarMonth, safeDay)
        : convertLunarToSolar(y, STATE.lunarMonth, safeDay, STATE.lunarIsLeap && leapMonth === STATE.lunarMonth);

    const mainEl = document.getElementById('lunar-result-main');
    const specialEl = document.getElementById('lunar-special-badge');

    if (!conv.valid) {
      if (mainEl) mainEl.textContent = conv.error || '변환할 수 없는 날짜입니다.';
      setText('lunar-term-chip', '');
      setText('lunar-result-meta1', '');
      setText('lunar-result-meta2', '');
      if (specialEl) specialEl.classList.add('hidden');
      return;
    }

    if (mainEl) {
      if (STATE.lunarDirection === 'solar-to-lunar') {
        mainEl.innerHTML =
          '음력 ' +
          conv.lunar.year +
          '년 <span class="accent-part">' +
          (conv.lunar.isLeapMonth ? '윤' : '') +
          conv.lunar.month +
          '월 ' +
          conv.lunar.day +
          '일</span>';
      } else {
        mainEl.innerHTML =
          '양력 ' +
          conv.solar.year +
          '년 <span class="accent-part">' +
          conv.solar.month +
          '월 ' +
          conv.solar.day +
          '일</span>';
      }
    }

    setText(
      'lunar-result-meta1',
      '일진 ' +
        conv.dayGanjiKo +
        '(' +
        conv.dayGanjiHanja +
        ') · ' +
        conv.zodiacTitle +
        ' (' +
        conv.lunarYearGanjiKo +
        ') · ' +
        conv.weekday +
        ' · ' +
        (conv.lunar.isLeapMonth ? '윤달' : '평달')
    );

    const termCtx = getSolarTermContext(conv.solar, conv.lunar, conv.lunarMonthDays);
    if (termCtx) {
      const chipText =
        (termCtx.isExactDay
          ? '오늘 절기: ' + termCtx.currentTerm.ko + '(' + termCtx.currentTerm.hanja + ')'
          : termCtx.currentTerm.ko + '(' + termCtx.currentTerm.hanja + ') +' + termCtx.daysSince + '일') +
        ' · 다음 ' +
        termCtx.nextTerm.ko +
        ' D-' +
        termCtx.daysUntil;
      setText('lunar-term-chip', chipText);
      setText(
        'lunar-result-meta2',
        '농력 ' +
          termCtx.nongliDayTraditional +
          ' · 절월 ' +
          termCtx.nongliMonthLabel +
          ' · 월상 ' +
          termCtx.lunarPhaseLabel
      );

      if (specialEl) {
        if (termCtx.matchingSpecial) {
          specialEl.textContent =
            '세시·잡절: ' +
            termCtx.matchingSpecial.name +
            '(' +
            termCtx.matchingSpecial.hanja +
            ') — ' +
            termCtx.matchingSpecial.note;
          specialEl.classList.remove('hidden');
        } else {
          specialEl.classList.add('hidden');
        }
      }

      // Render Guidance Accordion
      setText(
        'lunar-guidance-title',
        '현재 절기 [' + termCtx.currentTerm.ko + '(' + termCtx.currentTerm.hanja + ')] 기후 · 한·중 농사 해설'
      );
      const guidanceBody = document.getElementById('lunar-guidance-body');
      if (guidanceBody) {
        const t = termCtx.currentTerm;
        guidanceBody.innerHTML =
          '<div class="guidance-grid">' +
          '<div class="guidance-box"><h4>절기 의미 · 72후</h4><p>' +
          escapeHtml(t.meaning) +
          '</p><p class="sub-line">현재 물후: ' +
          escapeHtml(termCtx.houLabel) +
          ' (입절 시각 ' +
          escapeHtml(t.solar.month + '/' + t.solar.day + ' ' + t.kstTimeLabel + ' KST') +
          ')</p></div>' +
          '<div class="guidance-box"><h4>3후 (초후 · 차후 · 말후)</h4><p>' +
          (t.threeHou || []).map((h, idx) => (idx + 1) + '후: ' + escapeHtml(h)).join(' / ') +
          '</p></div>' +
          '<div class="guidance-box"><h4>한국 전통 농사 (농사직설·세시기)</h4><p>' +
          escapeHtml(t.koreaFarming) +
          '</p></div>' +
          '<div class="guidance-box"><h4>중국 전통 농사 (제민요술·농력)</h4><p>' +
          escapeHtml(t.chinaFarming) +
          '</p></div>' +
          '</div>';
      }

      // Render Almanac Grid for active solar year
      renderSolarTermsAlmanac(conv.solar.year, termCtx.currentTerm.index);
    }
  }

  function renderSolarTermsAlmanac(solarYear, activeTermIndex) {
    setText('lunar-almanac-title', solarYear + '년 24절기 · 한식·삼복 일람 (클릭하여 변환)');
    const grid = document.getElementById('lunar-almanac-grid');
    if (!grid) return;

    document.querySelectorAll('.almanac-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-almanac-tab') === STATE.almanacTab);
    });

    if (STATE.almanacTab === 'special') {
      const specials = getFarmingSpecialDaysForYear(solarYear);
      grid.innerHTML = specials
        .map(
          (sp) =>
            '<button type="button" class="almanac-item" data-almanac-y="' +
            sp.solar.year +
            '" data-almanac-m="' +
            sp.solar.month +
            '" data-almanac-d="' +
            sp.solar.day +
            '">' +
            '<div class="almanac-item-top"><span class="almanac-name">' +
            escapeHtml(sp.name + '(' + sp.hanja + ')') +
            '</span><span class="almanac-date">' +
            sp.solar.month +
            '월 ' +
            sp.solar.day +
            '일</span></div>' +
            '<div class="almanac-sub">' +
            escapeHtml(sp.lunarLabel + ' · ' + sp.category) +
            '</div>' +
            '<div class="almanac-sub">' +
            escapeHtml(sp.note) +
            '</div></button>'
        )
        .join('');
    } else {
      const terms = getSolarTermsForYear(solarYear).filter((t) =>
        STATE.almanacTab === 'all' ? true : t.season === STATE.almanacTab
      );
      grid.innerHTML = terms
        .map(
          (t) =>
            '<button type="button" class="almanac-item' +
            (t.index === activeTermIndex ? ' active' : '') +
            '" data-almanac-y="' +
            t.solar.year +
            '" data-almanac-m="' +
            t.solar.month +
            '" data-almanac-d="' +
            t.solar.day +
            '">' +
            '<div class="almanac-item-top"><span class="almanac-name">' +
            escapeHtml(t.ko + '(' + t.hanja + ')') +
            '</span><span class="almanac-date">' +
            t.solar.month +
            '/' +
            t.solar.day +
            ' ' +
            t.kstTimeLabel +
            '</span></div>' +
            '<div class="almanac-sub">' +
            escapeHtml(t.lunarLabel + ' · ' + t.monthBranchKo + '(' + t.wolryeong + ')') +
            '</div></button>'
        )
        .join('');
    }

    grid.querySelectorAll('.almanac-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const y = Number(btn.getAttribute('data-almanac-y'));
        const m = Number(btn.getAttribute('data-almanac-m'));
        const d = Number(btn.getAttribute('data-almanac-d'));
        if (!Number.isNaN(y) && !Number.isNaN(m) && !Number.isNaN(d)) {
          STATE.lunarDirection = 'solar-to-lunar';
          STATE.lunarYear = y;
          STATE.lunarMonth = m;
          STATE.lunarDay = d;
          STATE.lunarIsLeap = false;
          renderLunarPanel();
        }
      });
    });
  }

  /* =========================================================================
   * PANEL 2: ARCHAIC GANJI & SANTONG + POST-EPOCH PARSER
   * ========================================================================= */
  function renderArchaicPanel() {
    const astro = STATE.astroYear;
    const ganji = getGanjiForAstroYear(astro);
    const isPreSantong = astro < -103; // Before BC 104 (astroYear -103)

    setText(
      'santong-badge',
      isPreSantong ? '초진(BC 104) 이전 · 삼통력(태세) 변이 구간' : '초진(BC 104) 이후 · 현대 60갑자 일치 구간'
    );

    const panel = document.getElementById('archaic-panel');
    if (!panel) return;

    const santongIdx = isPreSantong ? mod(ganji.index + 1, 60) : ganji.index;
    const santongGanji = STATE.sexagenary.cycle[santongIdx];

    panel.innerHTML =
      '<div class="archaic-box">' +
      '<div class="archaic-box-label">고갑자 (세양 + 세음)</div>' +
      '<div class="archaic-box-main accent">' +
      escapeHtml(ganji.archaicKo + ' (' + ganji.archaicHanja + ')') +
      '</div>' +
      '<div class="archaic-box-sub">천간 세양: ' +
      escapeHtml(ganji.stem.seoyangKo + '(' + ganji.stem.seoyangHanja + ')') +
      ' · 지지 세음: ' +
      escapeHtml(ganji.branch.seumKo + '(' + ganji.branch.seumHanja + ')') +
      '</div></div>' +
      '<div class="archaic-box">' +
      '<div class="archaic-box-label">삼통력 · 태세기년법 판별</div>' +
      '<div class="archaic-box-main">' +
      escapeHtml(
        isPreSantong
          ? '태세 ' + santongGanji.ko + '(' + santongGanji.hanja + ') · ' + santongGanji.archaicKo
          : ganji.ko + '년(' + ganji.hanja + ') 그대로 일치'
      ) +
      '</div>' +
      '<div class="archaic-box-sub">' +
      escapeHtml(
        isPreSantong
          ? '한 무제 태초 원년(BC 104, 초진) 이전 사료에서는 세음·태세 표기가 1간지 차이를 보일 수 있습니다.'
          : 'BC 104년 태초력 이후로는 태세기년과 후대 60갑자·고갑자 표기가 동일하게 대응합니다.'
      ) +
      '</div></div>' +
      '<div class="archaic-box">' +
      '<div class="archaic-box-label">오행 · 상징 · 띠</div>' +
      '<div class="archaic-box-main">' +
      escapeHtml(ganji.symbolTitle + ' (' + ganji.branch.animal + '띠)') +
      '</div>' +
      '<div class="archaic-box-sub">천간 ' +
      escapeHtml(ganji.stem.ko + '(' + ganji.stem.hanja + ') · ' + ganji.stem.element + ' / 지지 ' + ganji.branch.ko + '(' + ganji.branch.hanja + ')') +
      '</div></div>' +
      '<div class="archaic-box">' +
      '<div class="archaic-box-label">납음오행 (納音五行)</div>' +
      '<div class="archaic-box-main">' +
      escapeHtml(ganji.nayinKo + ' (' + ganji.nayinHanja + ')') +
      '</div>' +
      '<div class="archaic-box-sub">60갑자 ' +
      (ganji.index + 1) +
      '번째 순환 · 60년 주기 기준</div></div>';
  }

  function parseChineseNumber(str) {
    if (!str) return null;
    if (/^\d+$/.test(str)) return Number(str);
    const digits = {'영': 0, '零': 0, '〇': 0, '일': 1, '一': 1, '壹': 1, '이': 2, '二': 2, '再': 2, '재': 2, '삼': 3, '三': 3, '사': 4, '四': 4, '오': 5, '五': 5, '육': 6, '六': 6, '칠': 7, '七': 7, '팔': 8, '八': 8, '구': 9, '九': 9};
    const units = {'십': 10, '十': 10, '백': 100, '百': 100, '천': 1000, '千': 1000};
    let total = 0;
    let current = 0;
    let matched = false;
    for (const ch of str) {
      if (digits[ch] !== undefined) {
        current = digits[ch];
        matched = true;
      } else if (units[ch] !== undefined) {
        total += (current || 1) * units[ch];
        current = 0;
        matched = true;
      }
    }
    return matched ? total + current : null;
  }

  function runPostEpochParse() {
    const input = document.getElementById('post-epoch-input');
    const out = document.getElementById('post-epoch-result');
    if (!input || !out || !STATE.sexagenary) return;
    const raw = input.value.trim();
    if (!raw) {
      out.innerHTML = '<span class="sub-line">기원후 표기(예: 崇禎紀元後再己巳, 開國504年)를 입력해 주세요.</span>';
      return;
    }

    const cleaned = raw.replace(/\s+/g, '');
    const anchor = STATE.postEpochAnchors.find((a) =>
      a.aliases.some((alias) => cleaned.includes(alias))
    );

    if (!anchor) {
      out.innerHTML =
        '<span class="sub-line">인식 가능한 기원(숭정기원후, 개국, 홍무, 만력, 영력)을 찾지 못했습니다.</span>';
      return;
    }

    let aliasMatched = '';
    for (const al of anchor.aliases) {
      if (cleaned.includes(al) && al.length > aliasMatched.length) aliasMatched = al;
    }
    const tail = cleaned.slice(cleaned.indexOf(aliasMatched) + aliasMatched.length);

    // Check if tail contains a 60-ganji (e.g. 再己巳 / 3임진 / 四癸丑)
    let matchedGanji = null;
    for (const g of STATE.sexagenary.cycle) {
      if (tail.includes(g.hanja) || tail.includes(g.ko)) {
        matchedGanji = g;
        break;
      }
    }

    if (matchedGanji) {
      const token = tail.includes(matchedGanji.hanja) ? matchedGanji.hanja : matchedGanji.ko;
      const prefix = tail.slice(0, tail.indexOf(token)).replace(/제|第/g, '');
      const cycleCount = parseChineseNumber(prefix) || 1;
      const epochGanji = getGanjiForAstroYear(anchor.epochStartYear);
      let firstOffset = mod(matchedGanji.index - epochGanji.index, 60);
      if (firstOffset === 0) firstOffset = 0;
      const targetAstro = anchor.epochStartYear + firstOffset + (cycleCount - 1) * 60;
      const g = getGanjiForAstroYear(targetAstro);

      out.innerHTML =
        '<div><strong>' +
        escapeHtml(raw) +
        '</strong> → <strong class="era-highlight">' +
        escapeHtml(formatHistoricalYear(targetAstro) + ' (' + g.ko + '년 · ' + g.hanja + ')') +
        '</strong></div>' +
        '<div class="sub-line">' +
        escapeHtml(
          anchor.nameKo +
            '(' +
            anchor.epochStartYear +
            '년) 기점 ' +
            cycleCount +
            '번째 ' +
            matchedGanji.ko +
            '년(' +
            matchedGanji.hanja +
            ') · ' +
            anchor.note
        ) +
        '</div>' +
        '<div style="margin-top:8px"><button type="button" class="btn btn-primary btn-xs" id="btn-jump-epoch-year" data-epoch-astro="' +
        targetAstro +
        '">' +
        escapeHtml(formatHistoricalYear(targetAstro)) +
        '로 이동</button></div>';

      const jumpBtn = document.getElementById('btn-jump-epoch-year');
      if (jumpBtn) {
        jumpBtn.addEventListener('click', () => setAstroYear(targetAstro, 1, 1));
      }
      return;
    }

    // Otherwise check direct ordinal year (e.g. 開國504年, 개국오백사년)
    const numStr = tail.replace(/년|年/g, '');
    const ordinal = parseChineseNumber(numStr);
    if (ordinal && ordinal >= 1) {
      const targetAstro = anchor.epochStartYear + ordinal - 1;
      const g = getGanjiForAstroYear(targetAstro);
      out.innerHTML =
        '<div><strong>' +
        escapeHtml(raw) +
        '</strong> → <strong class="era-highlight">' +
        escapeHtml(formatHistoricalYear(targetAstro) + ' (' + g.ko + '년 · ' + g.hanja + ')') +
        '</strong></div>' +
        '<div class="sub-line">' +
        escapeHtml(anchor.nameKo + '(' + anchor.epochStartYear + '년) 원년 기산 ' + ordinal + '년째') +
        '</div>' +
        '<div style="margin-top:8px"><button type="button" class="btn btn-primary btn-xs" id="btn-jump-epoch-year">' +
        escapeHtml(formatHistoricalYear(targetAstro)) +
        '로 이동</button></div>';
      const jumpBtn = document.getElementById('btn-jump-epoch-year');
      if (jumpBtn) {
        jumpBtn.addEventListener('click', () => setAstroYear(targetAstro, 1, 1));
      }
      return;
    }

    out.innerHTML = '<span class="sub-line">간지 또는 연차 숫자를 함께 입력해 주세요 (예: 崇禎紀元後再己巳, 開國504年).</span>';
  }

  /* =========================================================================
   * PANEL 3: EAST ASIA 4-COUNTRY DYNASTY TABLE (DESKTOP 4-COL + MOBILE COMPACT)
   * ========================================================================= */
  function renderDynastiesPanel() {
    const astro = STATE.astroYear;
    const columns = [
      {id: 'korea', meta: COUNTRY_META.korea, lines: resolveCountryEntries(STATE.korea, astro), shogunNote: ''},
      {id: 'china', meta: COUNTRY_META.china, lines: resolveCountryEntries(STATE.china, astro), shogunNote: ''},
      {id: 'japan', meta: COUNTRY_META.japan, lines: resolveCountryEntries(STATE.japan, astro), shogunNote: getShogunNote(astro)},
      {id: 'vietnam', meta: COUNTRY_META.vietnam, lines: resolveCountryEntries(STATE.vietnam, astro), shogunNote: ''},
    ];

    // Summary badge for header & bookmarks
    const summaryParts = columns
      .map((c) => {
        const first = c.lines[0];
        if (!first) return null;
        const info = computeReignInfo(first, astro);
        return first.eraName && info.hasValidEraNum
          ? first.dynasty + ' ' + first.eraName + ' ' + info.reignLabel
          : first.dynasty + ' ' + first.ruler + (info.showReignCount ? ' ' + info.reignLabel : '');
      })
      .filter(Boolean);
    STATE.lastSummaryBadge = summaryParts.join(' · ');
    setText('dynasty-summary-badge', formatHistoricalYear(astro));

    const container = document.getElementById('dynasty-table-container');
    if (!container) return;

    // 1. Desktop 4-Column Comparison Table
    const desktopHead =
      '<thead><tr><th>구분</th>' +
      columns
        .map((c) => {
          const seq = isSequentialTransition(c.lines);
          return (
            '<th><div class="country-head-cell"><span class="country-tag"><img class="country-flag" src="' +
            c.meta.flag +
            '" alt="' +
            c.meta.name +
            '" />' +
            c.meta.name +
            '</span>' +
            (c.lines.length > 1 ? '<span class="transition-tag">' + (seq ? '개원·교체' : '병립기') + '</span>' : '') +
            '</div></th>'
          );
        })
        .join('') +
      '</tr></thead>';

    const rowDynasty =
      '<tr><th>왕조</th>' +
      columns
        .map((c) => {
          const unique = [];
          const seen = new Set();
          for (const l of c.lines) {
            if (!seen.has(l.dynasty)) {
              seen.add(l.dynasty);
              unique.push({dynasty: l.dynasty, dynastyHanja: l.dynastyHanja});
            }
          }
          if (!unique.length) return '<td><span class="sub-line">기록 없음</span></td>';
          const items = unique
            .map(
              (u) =>
                '<div class="cell-line"><strong>' +
                escapeHtml(u.dynasty) +
                '</strong>' +
                (u.dynastyHanja ? '<div class="hanja-inline" style="margin-left:0">(' + escapeHtml(u.dynastyHanja) + ')</div>' : '') +
                '</div>'
            )
            .join('');
          const shogun = c.shogunNote ? '<div class="shogun-note">' + escapeHtml(c.shogunNote) + '</div>' : '';
          return '<td>' + items + shogun + '</td>';
        })
        .join('') +
      '</tr>';

    const rowRuler =
      '<tr><th>왕명</th>' +
      columns
        .map((c) => {
          if (!c.lines.length) return '<td><span class="sub-line">—</span></td>';
          const seq = isSequentialTransition(c.lines);
          const multiDyn = new Set(c.lines.map((l) => l.dynasty)).size > 1;
          return (
            '<td>' +
            c.lines
              .map(
                (l, idx) =>
                  '<div class="cell-line">' +
                  (multiDyn ? '<div class="sub-line">' + escapeHtml(l.dynasty) + '</div>' : '') +
                  '<strong>' +
                  (seq && idx > 0 ? '<span class="era-highlight">→ </span>' : '') +
                  escapeHtml(l.ruler) +
                  '</strong>' +
                  (l.rulerHanja ? '<span class="hanja-inline">(' + escapeHtml(l.rulerHanja) + ')</span>' : '') +
                  '</div>'
              )
              .join('') +
            '</td>'
          );
        })
        .join('') +
      '</tr>';

    const rowEra =
      '<tr><th>연호 · 재위</th>' +
      columns
        .map((c) => {
          if (!c.lines.length) return '<td><span class="sub-line">—</span></td>';
          const seq = isSequentialTransition(c.lines);
          return (
            '<td>' +
            c.lines
              .map((l, idx) => {
                const info = computeReignInfo(l, astro);
                const arrow = seq && idx > 0 ? '→ ' : '';
                let main = '<span class="sub-line">—</span>';
                if (l.eraName) {
                  main =
                    '<span class="era-highlight">' +
                    arrow +
                    escapeHtml(l.eraName) +
                    (info.hasValidEraNum ? ' ' + escapeHtml(info.reignLabel) : '') +
                    '</span>' +
                    (l.eraHanja ? '<span class="hanja-inline">(' + escapeHtml(l.eraHanja) + ')</span>' : '');
                } else if (info.showReignCount) {
                  main = '<span class="era-highlight">' + arrow + '재위 ' + escapeHtml(info.reignLabel) + '</span>';
                }
                const note = l.periodNote ? '<div class="sub-line">' + escapeHtml(l.periodNote) + '</div>' : '';
                return '<div class="cell-line">' + main + note + '</div>';
              })
              .join('') +
            '</td>'
          );
        })
        .join('') +
      '</tr>';

    const rowSpan =
      '<tr><th>재위연간</th>' +
      columns
        .map((c) => {
          if (!c.lines.length) return '<td><span class="sub-line">—</span></td>';
          return (
            '<td>' +
            c.lines
              .map(
                (l) =>
                  '<div class="cell-line"><span class="sub-line" style="font-variant-numeric:tabular-nums">' +
                  escapeHtml(formatTableYear(l.startAstroYear) + ' ~ ' + formatTableYear(l.endAstroYear)) +
                  '</span></div>'
              )
              .join('') +
            '</td>'
          );
        })
        .join('') +
      '</tr>';

    const desktopHtml =
      '<table class="dynasty-desktop-table">' +
      desktopHead +
      '<tbody>' +
      rowDynasty +
      rowRuler +
      rowEra +
      rowSpan +
      '</tbody></table>';

    // 2. Mobile Compact Table (All 4 countries visible at once)
    const mobileRows = columns
      .map((c) => {
        const seq = isSequentialTransition(c.lines);
        const rulerCol = c.lines.length
          ? c.lines
              .map(
                (l, idx) =>
                  '<div class="cell-line"><div class="sub-line">' +
                  escapeHtml(l.dynasty) +
                  '</div><strong>' +
                  (seq && idx > 0 ? '→ ' : '') +
                  escapeHtml(l.ruler) +
                  '</strong>' +
                  (l.rulerHanja ? '<span class="hanja-inline">(' + escapeHtml(l.rulerHanja) + ')</span>' : '') +
                  '</div>'
              )
              .join('') + (c.shogunNote ? '<div class="shogun-note">' + escapeHtml(c.shogunNote) + '</div>' : '')
          : '<span class="sub-line">기록 없음</span>';

        const eraCol = c.lines.length
          ? c.lines
              .map((l, idx) => {
                const info = computeReignInfo(l, astro);
                const arrow = seq && idx > 0 ? '→ ' : '';
                const label = l.eraName
                  ? '<span class="era-highlight">' +
                    arrow +
                    escapeHtml(l.eraName) +
                    (info.hasValidEraNum ? ' ' + escapeHtml(info.reignLabel) : '') +
                    '</span>'
                  : info.showReignCount
                    ? '<span class="era-highlight">' + arrow + '재위 ' + escapeHtml(info.reignLabel) + '</span>'
                    : '<span class="sub-line">—</span>';
                return (
                  '<div class="cell-line">' +
                  label +
                  '<div class="sub-line">' +
                  escapeHtml(formatTableYear(l.startAstroYear) + '~' + formatTableYear(l.endAstroYear)) +
                  '</div></div>'
                );
              })
              .join('')
          : '<span class="sub-line">—</span>';

        return (
          '<tr><th><div class="country-tag"><img class="country-flag" src="' +
          c.meta.flag +
          '" alt="' +
          c.meta.name +
          '" /><span>' +
          c.meta.name +
          '</span></div>' +
          (c.lines.length > 1 ? '<div class="transition-tag">' + (seq ? '개원·교체' : '병립기') + '</div>' : '') +
          '</th><td>' +
          rulerCol +
          '</td><td>' +
          eraCol +
          '</td></tr>'
        );
      })
      .join('');

    const mobileHtml =
      '<table class="dynasty-mobile-table"><thead><tr><th>국가</th><th>왕조 · 왕명</th><th>연호 · 재위연간</th></tr></thead><tbody>' +
      mobileRows +
      '</tbody></table>';

    container.innerHTML = desktopHtml + mobileHtml;
  }

  /* =========================================================================
   * JSON MANIFEST EXPLORER
   * ========================================================================= */
  function renderManifestList() {
    const listEl = document.getElementById('json-file-list');
    const previewEl = document.getElementById('json-preview');
    if (!listEl || !STATE.manifest) return;
    setText('manifest-meta', 'json/manifest.json (' + STATE.manifest.files.length + '개 파일)');

    listEl.innerHTML = STATE.manifest.files
      .map(
        (f) =>
          '<button type="button" class="json-item" data-json-path="./' +
          escapeHtml(f.path) +
          '">' +
          '<span class="json-item-path">' +
          escapeHtml(f.path) +
          '</span>' +
          '<span class="json-item-desc">' +
          escapeHtml(f.description) +
          ' (' +
          escapeHtml(f.countLabel) +
          ')</span></button>'
      )
      .join('');

    listEl.querySelectorAll('.json-item').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const p = btn.getAttribute('data-json-path');
        if (!p || !previewEl) return;
        previewEl.classList.remove('hidden');
        previewEl.textContent = 'fetch("' + p + '") 불러오는 중...';
        try {
          const data = await fetchJson(p);
          const snippet = JSON.stringify(data, null, 2).slice(0, 3200);
          previewEl.textContent = '// ' + p + '\n' + snippet + (snippet.length >= 3200 ? '\n... (생략됨)' : '');
        } catch (err) {
          previewEl.textContent = '불러오기 오류: ' + String(err);
        }
      });
    });
  }

  /* =========================================================================
   * PANEL REORDERING (DRAG & DROP + UP/DOWN BUTTONS + LOCALSTORAGE)
   * ========================================================================= */
  function loadPanelOrder() {
    try {
      const raw = localStorage.getItem(PANEL_ORDER_KEY);
      if (!raw) return DEFAULT_PANEL_ORDER.slice();
      const parsed = JSON.parse(raw);
      if (
        Array.isArray(parsed) &&
        parsed.length === DEFAULT_PANEL_ORDER.length &&
        DEFAULT_PANEL_ORDER.every((id) => parsed.includes(id))
      ) {
        return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_PANEL_ORDER.slice();
  }

  function savePanelOrder() {
    try {
      localStorage.setItem(PANEL_ORDER_KEY, JSON.stringify(STATE.panelOrder));
    } catch {
      // ignore
    }
  }

  function applyPanelOrderToDom() {
    const stack = document.getElementById('reorderable-panels');
    if (!stack) return;
    STATE.panelOrder.forEach((panelId, idx) => {
      const section = stack.querySelector('.panel-wrapper[data-panel-id="' + panelId + '"]');
      if (!section) return;
      stack.appendChild(section);
      const badge = section.querySelector('.panel-index-badge');
      if (badge) badge.textContent = String(idx + 1).padStart(2, '0');
      const upBtn = section.querySelector('.panel-move-up');
      const downBtn = section.querySelector('.panel-move-down');
      if (upBtn) upBtn.disabled = idx === 0;
      if (downBtn) downBtn.disabled = idx === STATE.panelOrder.length - 1;
    });

    const isDefault = STATE.panelOrder.every((id, i) => id === DEFAULT_PANEL_ORDER[i]);
    const resetBtn = document.getElementById('btn-reset-panel-order');
    if (resetBtn) resetBtn.classList.toggle('hidden', isDefault);
  }

  function movePanelByDelta(panelId, delta) {
    const idx = STATE.panelOrder.indexOf(panelId);
    const nextIdx = idx + delta;
    if (idx === -1 || nextIdx < 0 || nextIdx >= STATE.panelOrder.length) return;
    const copy = STATE.panelOrder.slice();
    const [moved] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, moved);
    STATE.panelOrder = copy;
    savePanelOrder();
    applyPanelOrderToDom();
  }

  function bindPanelReorderEvents() {
    const stack = document.getElementById('reorderable-panels');
    if (!stack) return;

    stack.querySelectorAll('.panel-wrapper').forEach((section) => {
      const panelId = section.getAttribute('data-panel-id');
      const handle = section.querySelector('.panel-reorder-bar');
      const upBtn = section.querySelector('.panel-move-up');
      const downBtn = section.querySelector('.panel-move-down');

      if (upBtn) upBtn.addEventListener('click', () => movePanelByDelta(panelId, -1));
      if (downBtn) downBtn.addEventListener('click', () => movePanelByDelta(panelId, 1));

      if (handle) {
        handle.addEventListener('dragstart', (e) => {
          STATE.draggedPanelId = panelId;
          section.classList.add('dragging');
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text/plain', panelId || '');
          }
        });
        handle.addEventListener('dragend', () => {
          STATE.draggedPanelId = null;
          stack.querySelectorAll('.panel-wrapper').forEach((el) => {
            el.classList.remove('dragging', 'drag-over');
          });
        });
      }

      section.addEventListener('dragover', (e) => {
        if (!STATE.draggedPanelId || STATE.draggedPanelId === panelId) return;
        e.preventDefault();
        section.classList.add('drag-over');
      });

      section.addEventListener('dragleave', () => {
        section.classList.remove('drag-over');
      });

      section.addEventListener('drop', (e) => {
        e.preventDefault();
        section.classList.remove('drag-over');
        const fromId = STATE.draggedPanelId;
        if (!fromId || fromId === panelId) return;
        const fromIdx = STATE.panelOrder.indexOf(fromId);
        const toIdx = STATE.panelOrder.indexOf(panelId);
        if (fromIdx === -1 || toIdx === -1) return;
        const copy = STATE.panelOrder.slice();
        const [moved] = copy.splice(fromIdx, 1);
        copy.splice(toIdx, 0, moved);
        STATE.panelOrder = copy;
        savePanelOrder();
        applyPanelOrderToDom();
      });
    });

    const resetBtn = document.getElementById('btn-reset-panel-order');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        STATE.panelOrder = DEFAULT_PANEL_ORDER.slice();
        savePanelOrder();
        applyPanelOrderToDom();
        showToast('화면 순서를 기본값으로 되돌렸습니다.');
      });
    }
  }

  /* =========================================================================
   * STATE MUTATION & MASTER RENDER
   * ========================================================================= */
  function setAstroYear(nextAstro, syncMonth, syncDay, forceSolarToday) {
    const clamped = Math.max(-2499, Math.min(2500, nextAstro));
    STATE.astroYear = clamped;
    if (typeof syncMonth === 'number') STATE.month = syncMonth;
    if (typeof syncDay === 'number') STATE.day = syncDay;

    // Sync lunar converter automatically when in supported range (1000..2050)
    if (clamped >= LUNAR_MIN_YEAR && clamped <= LUNAR_MAX_YEAR) {
      STATE.lunarYear = clamped;
      if (typeof syncMonth === 'number') STATE.lunarMonth = syncMonth;
      if (typeof syncDay === 'number') STATE.lunarDay = syncDay;
      STATE.lunarIsLeap = false;
      STATE.lunarManualOpen = false;
    }
    if (forceSolarToday) {
      STATE.lunarDirection = 'solar-to-lunar';
    }
    renderAll();
  }

  function jumpToToday() {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth() + 1;
    const d = now.getDate();
    STATE.yearUnit = 'ad';
    setAstroYear(y, m, d, true);
    showToast('오늘 날짜(' + y + '년 ' + m + '월 ' + d + '일)로 이동했습니다.');
  }

  function renderAll() {
    if (!STATE.sexagenary) return;
    renderControlsAndHero();
    renderLunarPanel();
    renderArchaicPanel();
    renderDynastiesPanel();
    if (STATE.extrasOpen) renderExtras();
  }

  /* =========================================================================
   * EVENT BINDINGS
   * ========================================================================= */
  function bindEvents() {
    // Year unit toggle (서기 / 단기 / 불기)
    document.querySelectorAll('.unit-btn[data-unit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const unit = btn.getAttribute('data-unit');
        if (unit) {
          STATE.yearUnit = unit;
          renderControlsAndHero();
        }
      });
    });

    // BC/AD toggle button
    const eraBtn = document.getElementById('btn-era-toggle');
    if (eraBtn) {
      eraBtn.addEventListener('click', () => {
        const h = fromAstroYear(STATE.astroYear);
        setAstroYear(toAstroYear(h.year, !h.isBC), 1, 1);
      });
    }

    // Year numeric input
    const yearInput = document.getElementById('year-input');
    const commitYearInput = () => {
      if (!yearInput) return;
      const val = parseInt(yearInput.value, 10);
      if (Number.isNaN(val)) return;
      let nextAstro = val;
      if (STATE.yearUnit === 'dangi') {
        nextAstro = val - 2333;
      } else if (STATE.yearUnit === 'bulgi') {
        nextAstro = val - 544;
      } else {
        const h = fromAstroYear(STATE.astroYear);
        nextAstro = toAstroYear(Math.max(1, val), h.isBC);
      }
      setAstroYear(nextAstro, 1, 1);
    };
    if (yearInput) {
      yearInput.addEventListener('change', commitYearInput);
      yearInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') commitYearInput();
      });
    }

    // -1 / +1 buttons
    document.querySelectorAll('[data-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const step = Number(btn.getAttribute('data-step')) || 0;
        setAstroYear(STATE.astroYear + step, 1, 1);
      });
    });

    // Top "오늘" button
    const topTodayBtn = document.getElementById('btn-jump-today');
    if (topTodayBtn) topTodayBtn.addEventListener('click', jumpToToday);

    // 60-Ganji dropdown & +/-60 buttons
    const ganjiSel = document.getElementById('ganji-select');
    if (ganjiSel) {
      ganjiSel.addEventListener('change', () => {
        const targetIdx = Number(ganjiSel.value);
        if (Number.isNaN(targetIdx)) return;
        const currIdx = mod(STATE.astroYear - 4, 60);
        let diff = mod(targetIdx - currIdx, 60);
        if (diff > 30) diff -= 60;
        setAstroYear(STATE.astroYear + diff, 1, 1);
      });
    }
    const prev60 = document.getElementById('btn-ganji-prev60');
    const next60 = document.getElementById('btn-ganji-next60');
    if (prev60) prev60.addEventListener('click', () => setAstroYear(STATE.astroYear - 60, 1, 1));
    if (next60) next60.addEventListener('click', () => setAstroYear(STATE.astroYear + 60, 1, 1));

    // Quick tool buttons on top bar: 고갑자·삼통력 / 서양·세계 역법
    const quickArchaic = document.getElementById('btn-quick-archaic');
    if (quickArchaic) {
      quickArchaic.addEventListener('click', () => {
        const anchor = document.getElementById('panel-archaic-anchor');
        if (anchor) {
          anchor.scrollIntoView({behavior: 'smooth', block: 'center'});
          anchor.classList.add('flash-highlight');
          setTimeout(() => anchor.classList.remove('flash-highlight'), 1400);
        }
      });
    }
    const quickWestern = document.getElementById('btn-quick-western');
    if (quickWestern) {
      quickWestern.addEventListener('click', () => openExtrasModal('western'));
    }

    // Unified search autocomplete
    const searchInput = document.getElementById('unified-search');
    const dropdown = document.getElementById('autocomplete-list');
    if (searchInput && dropdown) {
      searchInput.addEventListener('input', () => {
        const raw = searchInput.value.trim();
        const q = raw.toLowerCase();
        if (!q) {
          dropdown.classList.add('hidden');
          dropdown.innerHTML = '';
          return;
        }

        const results = [];
        // Check direct year input like "1868", "BC 104", "기원전 104"
        const bcMatch = raw.match(/^(?:bc|기원전)\s*(\d{1,4})$/i);
        const adMatch = raw.match(/^(?:ad|서기)?\s*(\d{1,4})년?$/i);
        if (bcMatch) {
          const y = Number(bcMatch[1]);
          if (y >= 1 && y <= 2500) {
            results.push({kind: 'year', astroYear: toAstroYear(y, true), label: '기원전 ' + y + '년 (BC ' + y + ')', sub: '직접 이동'});
          }
        } else if (adMatch) {
          const y = Number(adMatch[1]);
          if (y >= 1 && y <= 2500) {
            results.push({kind: 'year', astroYear: y, label: '서기 ' + y + '년 (AD ' + y + ')', sub: '직접 이동'});
          }
        }

        for (const item of STATE.searchIndex) {
          if (item.searchText.includes(q)) {
            results.push(item);
            if (results.length >= 12) break;
          }
        }

        if (!results.length) {
          dropdown.innerHTML = '<div class="autocomplete-item">일치하는 왕조·연호·간지가 없습니다.</div>';
          dropdown.classList.remove('hidden');
          return;
        }

        dropdown.innerHTML = results
          .map(
            (m, i) =>
              '<button type="button" class="autocomplete-item" data-ac-idx="' +
              i +
              '"><span>' +
              escapeHtml(m.label) +
              '</span><span class="autocomplete-sub">' +
              escapeHtml(m.sub) +
              '</span></button>'
          )
          .join('');
        dropdown.classList.remove('hidden');

        dropdown.querySelectorAll('[data-ac-idx]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const chosen = results[Number(btn.getAttribute('data-ac-idx'))];
            if (!chosen) return;
            if (chosen.kind === 'ganji') {
              const currIdx = mod(STATE.astroYear - 4, 60);
              let diff = mod(chosen.ganjiIndex - currIdx, 60);
              if (diff > 30) diff -= 60;
              setAstroYear(STATE.astroYear + diff, 1, 1);
            } else {
              setAstroYear(chosen.astroYear, 1, 1);
            }
            searchInput.value = '';
            dropdown.classList.add('hidden');
          });
        });
      });

      document.addEventListener('click', (e) => {
        if (!searchInput.contains(e.target) && !dropdown.contains(e.target)) {
          dropdown.classList.add('hidden');
        }
      });
    }

    // Lunar converter controls
    const s2lBtn = document.getElementById('btn-lunar-s2l');
    const l2sBtn = document.getElementById('btn-lunar-l2s');
    const lunarTodayBtn = document.getElementById('btn-lunar-today');
    const lunarManualBtn = document.getElementById('btn-lunar-open-manual');
    const lunarYearInput = document.getElementById('lunar-year-input');
    const lunarMSel = document.getElementById('lunar-month-select');
    const lunarDSel = document.getElementById('lunar-day-select');
    const lunarLeapCb = document.getElementById('lunar-leap-checkbox');

    if (s2lBtn) {
      s2lBtn.addEventListener('click', () => {
        STATE.lunarDirection = 'solar-to-lunar';
        STATE.lunarIsLeap = false;
        renderLunarPanel();
      });
    }
    if (l2sBtn) {
      l2sBtn.addEventListener('click', () => {
        STATE.lunarDirection = 'lunar-to-solar';
        renderLunarPanel();
      });
    }
    if (lunarTodayBtn) lunarTodayBtn.addEventListener('click', jumpToToday);
    if (lunarManualBtn) {
      lunarManualBtn.addEventListener('click', () => {
        STATE.lunarManualOpen = true;
        renderLunarPanel();
      });
    }
    if (lunarYearInput) {
      const commitLunarYear = () => {
        const y = parseInt(lunarYearInput.value, 10);
        if (!Number.isNaN(y) && y >= LUNAR_MIN_YEAR && y <= LUNAR_MAX_YEAR) {
          STATE.lunarYear = y;
          renderLunarPanel();
        }
      };
      lunarYearInput.addEventListener('input', commitLunarYear);
      lunarYearInput.addEventListener('change', commitLunarYear);
    }
    if (lunarMSel) {
      lunarMSel.addEventListener('change', () => {
        STATE.lunarMonth = Number(lunarMSel.value) || 1;
        renderLunarPanel();
      });
    }
    if (lunarDSel) {
      lunarDSel.addEventListener('change', () => {
        STATE.lunarDay = Number(lunarDSel.value) || 1;
        renderLunarPanel();
      });
    }
    if (lunarLeapCb) {
      lunarLeapCb.addEventListener('change', () => {
        STATE.lunarIsLeap = Boolean(lunarLeapCb.checked);
        renderLunarPanel();
      });
    }
    document.querySelectorAll('.almanac-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-almanac-tab');
        if (tab) {
          STATE.almanacTab = tab;
          renderLunarPanel();
        }
      });
    });

    // Post-epoch parser
    const epochBtn = document.getElementById('btn-post-epoch-parse');
    const epochInput = document.getElementById('post-epoch-input');
    if (epochBtn) epochBtn.addEventListener('click', runPostEpochParse);
    if (epochInput) {
      epochInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') runPostEpochParse();
      });
    }
    document.querySelectorAll('.epoch-sample').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (epochInput) {
          epochInput.value = btn.getAttribute('data-expr') || '';
          runPostEpochParse();
        }
      });
    });

    bindPanelReorderEvents();
    bindExtrasEvents();
  }

  /* =========================================================================
   * EXTRAS MODAL (세기 연표·사건 / 역사 브리핑 / 서양·세계 역법 / 사료 메모)
   * ========================================================================= */
  function loadNotes() {
    try {
      const raw = localStorage.getItem(NOTES_STORAGE_KEY);
      if (!raw) return STARTER_NOTES.slice();
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : STARTER_NOTES.slice();
    } catch {
      return STARTER_NOTES.slice();
    }
  }

  function saveNotes() {
    try {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(STATE.notes));
    } catch {
      // ignore
    }
  }

  function showToast(msg) {
    const el = document.getElementById('app-toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    if (STATE.toastTimer) clearTimeout(STATE.toastTimer);
    STATE.toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
  }

  function getCenturyStart(astroYear) {
    return Math.floor((astroYear - 1) / 100) * 100 + 1;
  }

  function openExtrasModal(tab) {
    const modal = document.getElementById('extras-modal');
    if (!modal) return;
    STATE.extrasOpen = true;
    if (tab) STATE.extrasTab = tab;
    STATE.timelineStart = getCenturyStart(STATE.astroYear);
    modal.classList.remove('hidden');
    switchExtrasTab(STATE.extrasTab);
    renderExtras();
  }

  function closeExtrasModal() {
    const modal = document.getElementById('extras-modal');
    if (!modal) return;
    STATE.extrasOpen = false;
    modal.classList.add('hidden');
  }

  function switchExtrasTab(tab) {
    STATE.extrasTab = tab;
    document.querySelectorAll('[data-extras-tab]').forEach((btn) => {
      const active = btn.getAttribute('data-extras-tab') === tab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    ['timeline', 'briefing', 'western', 'notes'].forEach((pane) => {
      const el = document.getElementById('extras-pane-' + pane);
      if (el) el.classList.toggle('hidden', pane !== tab);
    });
    if (tab === 'briefing') {
      const input = document.getElementById('briefing-search-input');
      if (input && !input.value.trim()) {
        runBriefingSearch(String(fromAstroYear(STATE.astroYear).year));
      }
    }
  }

  function jumpToAstroYearAndClose(astroYear) {
    closeExtrasModal();
    setAstroYear(astroYear, 1, 1);
    window.scrollTo({top: 0, behavior: 'smooth'});
  }

  function renderExtras() {
    if (!STATE.sexagenary) return;
    const ganji = getGanjiForAstroYear(STATE.astroYear);
    const hist = fromAstroYear(STATE.astroYear);

    setText(
      'extras-ref-subtitle',
      '기준: ' + formatHistoricalYear(STATE.astroYear) + ' · ' + ganji.ko + '년(' + ganji.hanja + ')'
    );
    setText('tab-notes-label', '사료 메모 (' + STATE.notes.length + ')');

    const saved = STATE.notes.some((n) => n.year === hist.year && Boolean(n.isBC) === hist.isBC);
    setText('btn-bookmark-year', saved ? '저장됨 ✓' : '저장');

    renderTimelineTab();
    renderWesternTab();
    renderNotesTab();
  }

  function renderTimelineTab() {
    const start = STATE.timelineStart;
    const end = start + 99;
    setText(
      'timeline-range-title',
      '동양 4국 세기 연표 (' + formatHistoricalYear(start) + ' ~ ' + formatHistoricalYear(end) + ')'
    );

    const container = document.getElementById('timeline-chart-container');
    if (container) {
      const ticks = [start, start + 25, start + 50, start + 75, end];
      const axisHtml =
        '<div class="tl-axis"><span></span><div class="tl-ticks">' +
        ticks
          .map(
            (y) =>
              '<button type="button" class="tl-tick-btn" data-tl-year="' +
              y +
              '">' +
              escapeHtml(y <= 0 ? 'BC ' + (1 - y) : String(y)) +
              '</button>'
          )
          .join('') +
        '</div></div>';

      const markerPct =
        STATE.astroYear >= start && STATE.astroYear <= end
          ? ((STATE.astroYear - start + 0.5) / 100) * 100
          : null;

      const countries = [
        {key: 'korea', cls: 'kr', list: STATE.korea},
        {key: 'china', cls: 'cn', list: STATE.china},
        {key: 'japan', cls: 'jp', list: STATE.japan},
        {key: 'vietnam', cls: 'vn', list: STATE.vietnam},
      ];

      const rowsHtml = countries
        .map((c) => {
          const meta = COUNTRY_META[c.key];
          const overlapping = c.list.filter((entry) => entry.endAstroYear >= start && entry.startAstroYear <= end);
          const barsHtml = overlapping
            .map((entry) => {
              const s = Math.max(start, entry.startAstroYear);
              const e = Math.min(end, entry.endAstroYear);
              const leftPct = ((s - start) / 100) * 100;
              const widthPct = Math.max(4, ((e - s + 1) / 100) * 100);
              const midYear = Math.round((s + e) / 2);
              const label = entry.eraName ? entry.dynasty + ' ' + entry.eraName : entry.dynasty + ' ' + entry.ruler;
              return (
                '<button type="button" class="tl-bar ' +
                c.cls +
                '" style="left:' +
                leftPct.toFixed(2) +
                '%;width:' +
                Math.min(100 - leftPct, widthPct).toFixed(2) +
                '%;" data-tl-year="' +
                midYear +
                '" title="' +
                escapeHtml(label + ' (' + formatTableYear(entry.startAstroYear) + '~' + formatTableYear(entry.endAstroYear) + ')') +
                '">' +
                escapeHtml(label) +
                '</button>'
              );
            })
            .join('');

          const markerHtml =
            markerPct !== null ? '<div class="tl-marker" style="left:' + markerPct.toFixed(2) + '%;"></div>' : '';

          return (
            '<div class="tl-row"><div class="tl-country"><img class="country-flag" src="' +
            meta.flag +
            '" alt="' +
            meta.name +
            '" /><span>' +
            meta.name +
            '</span></div><div class="tl-track">' +
            barsHtml +
            markerHtml +
            '</div></div>'
          );
        })
        .join('');

      container.innerHTML = axisHtml + rowsHtml;
      container.querySelectorAll('[data-tl-year]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const y = Number(btn.getAttribute('data-tl-year'));
          if (!Number.isNaN(y)) jumpToAstroYearAndClose(y);
        });
      });
    }

    const exact = STATE.eventsByYear[String(STATE.astroYear)];
    let events = exact;
    let isExact = true;
    if (!events) {
      isExact = false;
      const fallback =
        STATE.eraFallbacks.find((b) => STATE.astroYear <= b.maxAstroYear) ||
        STATE.eraFallbacks[STATE.eraFallbacks.length - 1];
      events = fallback ? fallback.events : [];
    }
    setText('extras-events-title', formatHistoricalYear(STATE.astroYear) + ' 동서양 주요 역사 사건');
    setText(
      'extras-events-desc',
      isExact ? '내장 핵심 역사 연표 (한국사 · 동양사 · 서양사)' : '해당 시대 개관 요약 (한국사 · 동양사 · 서양사)'
    );
    const grid = document.getElementById('extras-events-grid');
    if (grid) {
      grid.innerHTML = events
        .map(
          (ev) =>
            '<article class="event-card"><div class="event-region">' +
            escapeHtml(ev.region) +
            '</div><h4 class="event-title">' +
            escapeHtml(ev.title) +
            '</h4><p class="event-detail">' +
            escapeHtml(ev.detail) +
            '</p></article>'
        )
        .join('');
    }
  }

  function renderWesternTab() {
    const conv = computeWesternCalendar();
    setText(
      'western-date-caption',
      '정밀 환산 기준일: ' +
        formatHistoricalYear(conv.astroYear) +
        ' ' +
        conv.month +
        '월 ' +
        conv.day +
        '일 (' +
        conv.selectedWeekday +
        ' · 일진 ' +
        conv.dayGanji.ko +
        '일/' +
        conv.dayGanji.hanja +
        '日)'
    );

    const mSel = document.getElementById('western-month-select');
    const dSel = document.getElementById('western-day-select');
    if (mSel && mSel.options.length === 0) {
      mSel.innerHTML = Array.from({length: 12}, (_, i) => i + 1)
        .map((m) => '<option value="' + m + '">' + m + '월</option>')
        .join('');
    }
    if (mSel) mSel.value = String(conv.month);

    if (dSel) {
      dSel.innerHTML = Array.from({length: conv.maxDay}, (_, i) => i + 1)
        .map((d) => '<option value="' + d + '">' + d + '일</option>')
        .join('');
      dSel.value = String(conv.day);
    }

    const dl = document.getElementById('western-dl');
    if (dl) {
      const rows = [
        [
          '그레고리력 · 로마숫자',
          conv.romanNumeral + ' (' + (conv.gregorianLeap ? '윤년' : '평년') + ' · 1/1 ' + conv.jan1Weekday + ')',
          '',
        ],
        [
          '율리우스력 (Julian)',
          conv.julianFormatted + (!conv.isBeforeReform ? ' (' + Math.abs(conv.julianDiffDays) + '일차)' : ' (개력 전 표준)'),
          '',
        ],
        ['이슬람력 (히즈라, AH)', conv.hijriExactDate + ' [' + conv.hijriRange + ']', ''],
        ['히브리력 (유대력, AM)', conv.hebrewExactDate + ' [' + conv.hebrewRange + ']', ''],
        ['단기 (檀紀 · +2333)', conv.dangi > 0 ? '단기 ' + conv.dangi + '년' : '기원 이전', ''],
        [
          '불기 (한국+544 / 상좌부+543)',
          conv.bulgi > 0 ? conv.bulgi + '년 / BE ' + conv.bulgiTheravada + '년' : '기원 이전',
          '',
        ],
        ['율리우스 적일 (JD)', 'JD ' + conv.activeJdn.toLocaleString(), 'jd-val'],
        [
          '선택일 요일 · 일진',
          conv.selectedWeekday + ' · ' + conv.dayGanji.ko + '일(' + conv.dayGanji.hanja + '日)',
          '',
        ],
      ];

      dl.innerHTML = rows
        .map(
          ([k, v, cls]) =>
            '<div class="western-row"><dt>' +
            escapeHtml(k) +
            '</dt><dd' +
            (cls ? ' class="' + cls + '"' : '') +
            '>' +
            escapeHtml(v) +
            '</dd></div>'
        )
        .join('');
    }
  }

  function runReverseLookup() {
    const input = document.getElementById('reverse-lookup-input');
    const out = document.getElementById('reverse-lookup-results');
    if (!input || !out) return;
    const raw = input.value.trim();
    if (!raw) {
      out.innerHTML = '';
      return;
    }

    const numMatch = raw.match(/(\d+)/);
    const targetNum = numMatch ? Number(numMatch[1]) : raw.includes('원년') ? 1 : null;
    const keyword = raw.replace(/\d+/g, '').replace(/원년|년|年/g, '').trim().toLowerCase();

    const pool =
      STATE.reverseMode === 'japan'
        ? STATE.japan
        : STATE.korea.concat(STATE.china, STATE.japan, STATE.vietnam);

    const matches = [];
    for (const entry of pool) {
      const hay = [entry.dynasty, entry.ruler, entry.rulerHanja || '', entry.eraName || '', entry.eraHanja || '']
        .join(' ')
        .toLowerCase();
      if (keyword && !hay.includes(keyword)) continue;

      const startNum = typeof entry.startYearNumber === 'number' ? entry.startYearNumber : 1;
      let astro = entry.startAstroYear;
      if (targetNum !== null) {
        const candidate = entry.startAstroYear + (targetNum - startNum);
        if (candidate < entry.startAstroYear || candidate > entry.endAstroYear) continue;
        astro = candidate;
      }

      const ordLabel = targetNum !== null ? (targetNum === 1 ? '원년' : targetNum + '년') : '개시';
      const title = entry.eraName ? entry.dynasty + ' ' + entry.eraName + ' ' + ordLabel : entry.dynasty + ' ' + entry.ruler + ' ' + ordLabel;

      matches.push({astroYear: astro, label: title + ' → ' + formatHistoricalYear(astro)});
      if (matches.length >= 12) break;
    }

    if (!matches.length) {
      out.innerHTML = '<span class="sub-line">일치하는 연호 또는 군주 연차를 찾지 못했습니다.</span>';
      return;
    }

    out.innerHTML = matches
      .map(
        (m) =>
          '<button type="button" class="preset-btn rev-hit" data-rev-year="' +
          m.astroYear +
          '">' +
          escapeHtml(m.label) +
          '</button>'
      )
      .join('');

    out.querySelectorAll('.rev-hit').forEach((btn) => {
      btn.addEventListener('click', () => {
        const y = Number(btn.getAttribute('data-rev-year'));
        if (!Number.isNaN(y)) {
          input.value = '';
          out.innerHTML = '';
          jumpToAstroYearAndClose(y);
        }
      });
    });
  }

  function runBriefingSearch(queryOverride) {
    const input = document.getElementById('briefing-search-input');
    const out = document.getElementById('briefing-results');
    if (!out || !STATE.sexagenary) return;

    const query = (typeof queryOverride === 'string' ? queryOverride : input ? input.value : '').trim();
    if (input && typeof queryOverride === 'string') input.value = query;
    if (!query) {
      out.innerHTML = '<div class="sub-line">조회할 연도, 왕조, 인물 또는 사건 키워드를 입력해 주세요.</div>';
      return;
    }

    const qLower = query.toLowerCase();
    const numericYear = /^(-?\d+)$/.test(query) ? Number(query) : null;
    const hitYears = new Set();
    if (numericYear !== null) hitYears.add(numericYear);

    for (const [yStr, evList] of Object.entries(STATE.eventsByYear)) {
      const matched = evList.some(
        (ev) =>
          ev.title.toLowerCase().includes(qLower) ||
          ev.detail.toLowerCase().includes(qLower) ||
          ev.region.toLowerCase().includes(qLower)
      );
      if (matched || yStr === query) hitYears.add(Number(yStr));
    }

    const allDyn = STATE.korea.concat(STATE.china, STATE.japan, STATE.vietnam);
    for (const d of allDyn) {
      const hay = [d.dynasty, d.ruler, d.eraName || '', d.eraHanja || '', d.rulerHanja || ''].join(' ').toLowerCase();
      if (hay.includes(qLower)) hitYears.add(d.startAstroYear);
      if (hitYears.size >= 15) break;
    }

    const sortedYears = Array.from(hitYears).sort((a, b) => a - b).slice(0, 8);
    if (!sortedYears.length) {
      out.innerHTML = '<div class="sub-line">"' + escapeHtml(query) + '"에 해당하는 내장 연대기 기록이 없습니다.</div>';
      return;
    }

    out.innerHTML = sortedYears
      .map((y) => {
        const g = getGanjiForAstroYear(y);
        const parts = [STATE.korea, STATE.china, STATE.japan, STATE.vietnam]
          .map((list) => resolveCountryEntries(list, y)[0])
          .filter(Boolean)
          .map((d) => {
            const info = computeReignInfo(d, y);
            return d.eraName && info.hasValidEraNum
              ? d.dynasty + ' ' + d.eraName + ' ' + info.reignLabel
              : d.dynasty + ' ' + d.ruler + (info.showReignCount ? ' ' + info.reignLabel : '');
          });
        const exactEv = STATE.eventsByYear[String(y)];
        const fallback =
          STATE.eraFallbacks.find((b) => y <= b.maxAstroYear) ||
          STATE.eraFallbacks[STATE.eraFallbacks.length - 1];
        const evList = exactEv || (fallback ? fallback.events : []);

        return (
          '<article class="briefing-item"><div class="briefing-item-head"><span class="briefing-year-title">' +
          escapeHtml(formatHistoricalYear(y) + ' · ' + g.ko + '년(' + g.hanja + ') · ' + g.archaicKo) +
          '</span><div class="step-buttons"><button type="button" class="btn btn-outline btn-xs bq-save" data-bq-year="' +
          y +
          '">메모 저장</button><button type="button" class="btn btn-primary btn-xs bq-jump" data-bq-year="' +
          y +
          '">연도 열기</button></div></div><div class="briefing-summary-line">' +
          escapeHtml(parts.join(' · ') || '4개국 왕조 정보 없음') +
          '</div><ul class="briefing-events-list">' +
          evList
            .map(
              (ev) =>
                '<li><strong>[' + escapeHtml(ev.region) + '] ' + escapeHtml(ev.title) + '</strong>: ' + escapeHtml(ev.detail) + '</li>'
            )
            .join('') +
          '</ul></article>'
        );
      })
      .join('');

    out.querySelectorAll('.bq-jump').forEach((btn) => {
      btn.addEventListener('click', () => {
        const y = Number(btn.getAttribute('data-bq-year'));
        if (!Number.isNaN(y)) jumpToAstroYearAndClose(y);
      });
    });
    out.querySelectorAll('.bq-save').forEach((btn) => {
      btn.addEventListener('click', () => {
        const y = Number(btn.getAttribute('data-bq-year'));
        if (!Number.isNaN(y)) {
          const h = fromAstroYear(y);
          const g = getGanjiForAstroYear(y);
          addNote({
            title: formatHistoricalYear(y) + ' (' + g.ko + '년) 브리핑 메모',
            year: h.year,
            isBC: h.isBC,
            ganjiKo: g.ko,
            ganjiHanja: g.hanja,
            summaryBadge: query,
            category: '세계사',
            content: '역사 브리핑 검색("' + query + '")에서 저장한 기준 연도 기록입니다.',
          });
        }
      });
    });
  }

  function addNote(input) {
    const newNote = Object.assign({}, input, {
      id: 'note-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6),
      createdAt: new Date().toISOString(),
    });
    STATE.notes.unshift(newNote);
    saveNotes();
    renderExtras();
    showToast('사료 메모에 저장되었습니다.');
  }

  function bookmarkCurrentYear() {
    const h = fromAstroYear(STATE.astroYear);
    if (STATE.notes.some((n) => n.year === h.year && Boolean(n.isBC) === h.isBC)) {
      switchExtrasTab('notes');
      showToast('이미 저장된 연도입니다.');
      return;
    }
    const g = getGanjiForAstroYear(STATE.astroYear);
    addNote({
      title: formatHistoricalYear(STATE.astroYear) + ' (' + g.ko + '년 · ' + g.hanja + ') 4개국 대조 기록',
      year: h.year,
      isBC: h.isBC,
      ganjiKo: g.ko,
      ganjiHanja: g.hanja,
      summaryBadge: STATE.lastSummaryBadge || formatHistoricalYear(STATE.astroYear),
      category: '왕조실록',
      content: formatHistoricalYear(STATE.astroYear) + ' 동양 4개국 왕조·연호 대조 북마크 (' + (STATE.lastSummaryBadge || '') + ').',
    });
  }

  function renderNotesTab() {
    const listEl = document.getElementById('notes-list');
    const filterEl = document.getElementById('notes-filter-input');
    if (!listEl) return;

    const q = filterEl ? filterEl.value.trim().toLowerCase() : '';
    const filtered = STATE.notes.filter((n) =>
      !q ? true : [n.title, n.content, n.category, n.ganjiKo, String(n.year)].join(' ').toLowerCase().includes(q)
    );

    if (!filtered.length) {
      listEl.innerHTML = '<div class="sub-line">표시할 사료 메모가 없습니다.</div>';
      return;
    }

    listEl.innerHTML = filtered
      .map((n) => {
        const astro = toAstroYear(n.year, Boolean(n.isBC));
        return (
          '<article class="note-card"><div class="note-card-head"><span class="note-card-title">' +
          escapeHtml(n.title) +
          '</span><span class="note-card-meta">' +
          escapeHtml(n.category + ' · ' + formatHistoricalYear(astro) + ' · ' + n.ganjiKo + '(' + n.ganjiHanja + ')') +
          '</span></div><p class="note-card-body">' +
          escapeHtml(n.content) +
          '</p><div class="note-card-actions"><button type="button" class="btn btn-outline btn-xs note-open-btn" data-note-astro="' +
          astro +
          '">연도 열기</button><button type="button" class="btn btn-outline btn-xs note-del-btn" data-note-id="' +
          escapeHtml(n.id) +
          '">삭제</button></div></article>'
        );
      })
      .join('');

    listEl.querySelectorAll('.note-open-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const astro = Number(btn.getAttribute('data-note-astro'));
        if (!Number.isNaN(astro)) jumpToAstroYearAndClose(astro);
      });
    });
    listEl.querySelectorAll('.note-del-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-note-id');
        STATE.notes = STATE.notes.filter((n) => n.id !== id);
        saveNotes();
        renderExtras();
        showToast('사료 메모가 삭제되었습니다.');
      });
    });
  }

  function exportNotesJson() {
    const blob = new Blob([JSON.stringify(STATE.notes, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'east-asia-archival-notes.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    showToast('사료 메모 JSON 파일이 저장되었습니다.');
  }

  function bindExtrasEvents() {
    STATE.notes = loadNotes();

    const openBtn = document.getElementById('btn-open-extras');
    const closeBtn = document.getElementById('btn-close-extras');
    const modal = document.getElementById('extras-modal');
    const bookmarkBtn = document.getElementById('btn-bookmark-year');

    if (openBtn) openBtn.addEventListener('click', () => openExtrasModal('timeline'));
    if (closeBtn) closeBtn.addEventListener('click', closeExtrasModal);
    if (bookmarkBtn) bookmarkBtn.addEventListener('click', bookmarkCurrentYear);
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeExtrasModal();
      });
    }
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && STATE.extrasOpen) closeExtrasModal();
    });

    document.querySelectorAll('[data-extras-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.getAttribute('data-extras-tab');
        if (tab) switchExtrasTab(tab);
      });
    });

    const prevTl = document.getElementById('btn-tl-prev');
    const currTl = document.getElementById('btn-tl-current');
    const nextTl = document.getElementById('btn-tl-next');
    if (prevTl) prevTl.addEventListener('click', () => { STATE.timelineStart = Math.max(-2499, STATE.timelineStart - 100); renderTimelineTab(); });
    if (currTl) currTl.addEventListener('click', () => { STATE.timelineStart = getCenturyStart(STATE.astroYear); renderTimelineTab(); });
    if (nextTl) nextTl.addEventListener('click', () => { STATE.timelineStart = Math.min(2001, STATE.timelineStart + 100); renderTimelineTab(); });

    const bBtn = document.getElementById('btn-briefing-search');
    const bCurr = document.getElementById('btn-briefing-current');
    const bInput = document.getElementById('briefing-search-input');
    if (bBtn) bBtn.addEventListener('click', () => runBriefingSearch());
    if (bCurr) bCurr.addEventListener('click', () => runBriefingSearch(String(fromAstroYear(STATE.astroYear).year)));
    if (bInput) bInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') runBriefingSearch(); });
    document.querySelectorAll('.briefing-sample').forEach((btn) => {
      btn.addEventListener('click', () => runBriefingSearch(btn.getAttribute('data-bq') || ''));
    });

    const mSel = document.getElementById('western-month-select');
    const dSel = document.getElementById('western-day-select');
    const wTodayBtn = document.getElementById('btn-western-today');
    if (mSel) mSel.addEventListener('change', () => { STATE.month = Number(mSel.value) || 1; renderWesternTab(); });
    if (dSel) dSel.addEventListener('change', () => { STATE.day = Number(dSel.value) || 1; renderWesternTab(); });
    if (wTodayBtn) {
      wTodayBtn.addEventListener('click', () => {
        const now = new Date();
        STATE.astroYear = now.getFullYear();
        STATE.month = now.getMonth() + 1;
        STATE.day = now.getDate();
        STATE.lunarYear = STATE.astroYear;
        STATE.lunarMonth = STATE.month;
        STATE.lunarDay = STATE.day;
        STATE.lunarDirection = 'solar-to-lunar';
        renderAll();
      });
    }

    const revJp = document.getElementById('btn-rev-japan');
    const revEa = document.getElementById('btn-rev-eastasia');
    const revInput = document.getElementById('reverse-lookup-input');
    if (revJp) {
      revJp.addEventListener('click', () => {
        STATE.reverseMode = 'japan';
        revJp.classList.add('active');
        if (revEa) revEa.classList.remove('active');
        if (revInput) revInput.placeholder = '예: 쇼토쿠 2, 다이쇼 8, 레이와 8';
        runReverseLookup();
      });
    }
    if (revEa) {
      revEa.addEventListener('click', () => {
        STATE.reverseMode = 'eastasia';
        revEa.classList.add('active');
        if (revJp) revJp.classList.remove('active');
        if (revInput) revInput.placeholder = '예: 선조 25, 강희 51, 쇼토쿠 2, 빈틴 8';
        runReverseLookup();
      });
    }
    if (revInput) revInput.addEventListener('input', runReverseLookup);

    const noteForm = document.getElementById('note-form');
    const fillBtn = document.getElementById('btn-note-fill-current');
    const exportBtn = document.getElementById('btn-notes-export');
    const filterInput = document.getElementById('notes-filter-input');
    if (fillBtn) {
      fillBtn.addEventListener('click', () => {
        const h = fromAstroYear(STATE.astroYear);
        const eraSel = document.getElementById('note-era-select');
        const yrInput = document.getElementById('note-year-input');
        const titleInput = document.getElementById('note-title-input');
        const g = getGanjiForAstroYear(STATE.astroYear);
        if (eraSel) eraSel.value = h.isBC ? 'BC' : 'AD';
        if (yrInput) yrInput.value = String(h.year);
        if (titleInput && !titleInput.value.trim()) {
          titleInput.value = formatHistoricalYear(STATE.astroYear) + ' (' + g.ko + '년) 사료 메모';
        }
      });
    }
    if (noteForm) {
      noteForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const titleEl = document.getElementById('note-title-input');
        const catEl = document.getElementById('note-category-select');
        const eraEl = document.getElementById('note-era-select');
        const yrEl = document.getElementById('note-year-input');
        const bodyEl = document.getElementById('note-content-input');
        const title = titleEl ? titleEl.value.trim() : '';
        const content = bodyEl ? bodyEl.value.trim() : '';
        if (!title || !content) return;
        const isBC = eraEl ? eraEl.value === 'BC' : false;
        const year = Math.max(1, Math.min(2500, Number(yrEl ? yrEl.value : 1868) || 1868));
        const astro = toAstroYear(year, isBC);
        const g = getGanjiForAstroYear(astro);
        addNote({
          title,
          year,
          isBC,
          ganjiKo: g.ko,
          ganjiHanja: g.hanja,
          summaryBadge: formatHistoricalYear(astro),
          category: catEl ? catEl.value : '왕조실록',
          content,
        });
        if (titleEl) titleEl.value = '';
        if (bodyEl) bodyEl.value = '';
      });
    }
    if (exportBtn) exportBtn.addEventListener('click', exportNotesJson);
    if (filterInput) filterInput.addEventListener('input', renderNotesTab);
  }

  function initTheme() {
    const toggle = document.getElementById('theme-toggle');
    let saved = null;
    try {
      saved = localStorage.getItem(THEME_STORAGE_KEY);
    } catch {
      saved = null;
    }
    const applyTheme = (theme) => {
      document.documentElement.setAttribute('data-theme', theme);
      if (toggle) toggle.textContent = theme === 'dark' ? '라이트' : '다크';
      try {
        localStorage.setItem(THEME_STORAGE_KEY, theme);
      } catch {
        // ignore
      }
    };
    applyTheme(saved === 'dark' ? 'dark' : 'light');
    if (toggle) {
      toggle.addEventListener('click', () => {
        const curr = document.documentElement.getAttribute('data-theme');
        applyTheme(curr === 'dark' ? 'light' : 'dark');
      });
    }
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})();
