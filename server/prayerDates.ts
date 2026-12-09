const TAIPEI_TIME_ZONE = "Asia/Taipei";

function partsToRecord(parts: Intl.DateTimeFormatPart[]) {
  return Object.fromEntries(parts.map(({ type, value }) => [type, value]));
}

function formatLunarDay(day: number) {
  const digits = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
  if (day >= 1 && day <= 9) return `初${digits[day]}`;
  if (day === 10) return "初十";
  if (day >= 11 && day <= 19) return `十${digits[day - 10]}`;
  if (day === 20) return "二十";
  if (day >= 21 && day <= 29) return `廿${digits[day - 20]}`;
  if (day === 30) return "三十";
  throw new RangeError(`Unexpected lunar day: ${day}`);
}

export function getTaipeiPrayerDates(date: Date = new Date()) {
  const gregorianParts = partsToRecord(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: TAIPEI_TIME_ZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date),
  );
  const lunarParts = partsToRecord(
    new Intl.DateTimeFormat("zh-TW-u-ca-chinese", {
      timeZone: TAIPEI_TIME_ZONE,
      year: "numeric",
      month: "long",
      day: "numeric",
    }).formatToParts(date),
  );

  const year = gregorianParts.year;
  const month = gregorianParts.month;
  const day = gregorianParts.day;
  const lunarMonthName = lunarParts.month;
  const lunarDay = Number(lunarParts.day);
  if (!year || !month || !day || !lunarMonthName || !Number.isInteger(lunarDay)) {
    throw new RangeError("Unable to determine the prayer application date.");
  }

  // The supplied birthday-card template already prints 月份壽星 after this value.
  const applicationLunarMonth = lunarMonthName.endsWith("月")
    ? lunarMonthName.slice(0, -1)
    : lunarMonthName;

  return {
    applicationDate: `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`,
    applicationLunarDate: `農曆${lunarMonthName}${formatLunarDay(lunarDay)}`,
    applicationLunarMonth,
  };
}
