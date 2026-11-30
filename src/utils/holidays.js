// 한국 공휴일 (대체공휴일·선거일 포함). 설날·추석·부처님오신날은 음력이라 해마다 직접 적어 둔다
// 새 해가 오면 아래 목록에 그 해 날짜를 추가하면 된다 (목록에 없는 해는 주말만 쉬는 날로 본다)
const FIXED = ['01-01', '03-01', '05-05', '06-06', '08-15', '10-03', '10-09', '12-25'];

const BY_YEAR = {
  2025: [
    '01-27', '01-28', '01-29', '01-30', // 임시공휴일, 설날 연휴
    '03-03', // 삼일절 대체
    '05-06', // 어린이날·부처님오신날 대체
    '06-03', // 대통령 선거
    '10-05', '10-06', '10-07', '10-08', // 추석 연휴, 대체
  ],
  2026: [
    '02-16', '02-17', '02-18', // 설날 연휴
    '03-02', // 삼일절 대체
    '05-24', '05-25', // 부처님오신날, 대체
    '06-03', // 지방선거
    '08-17', // 광복절 대체
    '09-24', '09-25', '09-26', // 추석 연휴
    '10-05', // 개천절 대체
  ],
  2027: [
    '02-06', '02-07', '02-08', '02-09', // 설날 연휴, 대체
    '05-13', // 부처님오신날
    '08-16', // 광복절 대체
    '09-14', '09-15', '09-16', // 추석 연휴
    '10-04', // 개천절 대체
    '10-11', // 한글날 대체
    '12-27', // 성탄절 대체
  ],
  2028: [
    '01-26', '01-27', '01-28', // 설날 연휴
    '04-12', // 국회의원 선거
    '05-02', // 부처님오신날
    '10-02', '10-04', '10-05', // 추석 연휴(10-03은 개천절과 겹침), 대체
  ],
};

export const isHoliday = (dateKey) => {
  const year = Number(dateKey.slice(0, 4));
  const md = dateKey.slice(5);
  return FIXED.includes(md) || (BY_YEAR[year]?.includes(md) ?? false);
};

const parse = (dateKey) => {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const toKey = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const isWorkday = (dateKey) => {
  const weekday = parse(dateKey).getDay();
  return weekday !== 0 && weekday !== 6 && !isHoliday(dateKey);
};

// 주말·공휴일이면 바로 전 근무일로 (연휴가 이어지면 계속 앞으로)
export const previousWorkday = (dateKey) => {
  const d = parse(dateKey);
  for (let i = 0; i < 31 && !isWorkday(toKey(d)); i += 1) d.setDate(d.getDate() - 1);
  return toKey(d);
};
