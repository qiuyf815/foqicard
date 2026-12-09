import { getPrayerCard } from "./prayerCards";

export const CARD_TIME_ZONE = "Asia/Taipei" as const;
const REPENTANCE_PERIOD_TEXT = "國曆每月 1～10 日（台灣時間）";
const NORMAL_PERIOD_TEXT = "全年開放申請";

export type CardAvailability = {
  isOpen: boolean;
  periodText: string;
  nextOpenDate: string | null;
  currentDate: string;
  timeZone: typeof CARD_TIME_ZONE;
};

function getTaipeiDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: CARD_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find(part => part.type === "year")?.value ?? "1970";
  const month = parts.find(part => part.type === "month")?.value ?? "01";
  const day = parts.find(part => part.type === "day")?.value ?? "01";
  return {
    year,
    month,
    day,
    dayNumber: Number(day),
    monthNumber: Number(month),
  };
}

function formatDate(year: number, month: number, day: number) {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function getCardAvailability(
  cardId: string,
  date: Date = new Date()
): CardAvailability {
  const { year, month, day, dayNumber, monthNumber } = getTaipeiDateParts(date);
  const currentDate = `${year}-${month}-${day}`;
  const isMonthlyCard =
    cardId === "repentance" ||
    getPrayerCard(cardId)?.type === "completed-month";

  if (!isMonthlyCard) {
    return {
      isOpen: true,
      periodText: NORMAL_PERIOD_TEXT,
      nextOpenDate: null,
      currentDate,
      timeZone: CARD_TIME_ZONE,
    };
  }

  if (dayNumber <= 10) {
    return {
      isOpen: true,
      periodText: REPENTANCE_PERIOD_TEXT,
      nextOpenDate: null,
      currentDate,
      timeZone: CARD_TIME_ZONE,
    };
  }

  const nextMonth = monthNumber === 12 ? 1 : monthNumber + 1;
  const nextYear = monthNumber === 12 ? Number(year) + 1 : Number(year);
  return {
    isOpen: false,
    periodText: REPENTANCE_PERIOD_TEXT,
    nextOpenDate: formatDate(nextYear, nextMonth, 1),
    currentDate,
    timeZone: CARD_TIME_ZONE,
  };
}
