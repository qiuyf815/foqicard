export const prayerCardIds = [
  "birthday",
  "exam",
  "career",
  "health",
  "deceased",
  "karmic-relief",
  "repentance",
] as const;

export type PrayerCardId = (typeof prayerCardIds)[number];
export type DedicationMode = "self" | "officiant";

export type MeritOption = {
  id: string;
  text: string;
};

export type PrayerCardDefinition = {
  id: PrayerCardId;
  title: string;
  shortTitle: string;
  description: string;
  period: "常態申請" | "非常態申請";
  image: string;
  accent: "rose" | "blue" | "terracotta" | "sage" | "gold" | "lotus";
  type: "merit-choice" | "daily-chant" | "completed-month";
  meritOptions: readonly MeritOption[];
  dedication: string;
};

const commonMeritOptions = [
  { id: "kshitigarbha-1080", text: "地藏菩薩聖號 1080 遍" },
  { id: "kshitigarbha-sutra", text: "地藏經一部" },
  { id: "great-compassion-7", text: "大悲咒 7 遍" },
] as const;

export const prayerCards: readonly PrayerCardDefinition[] = [
  {
    id: "birthday",
    title: "生日祈福卡（壽星卡）",
    shortTitle: "生日祈福卡",
    description: "每月農曆壽星祈福感念父母恩",
    period: "常態申請",
    image: "/foqicard/cards/birthday.jpg",
    accent: "rose",
    type: "merit-choice",
    meritOptions: [
      ...commonMeritOptions,
      { id: "parents-gratitude-1080", text: "報父母恩咒 1080 遍" },
    ],
    dedication: "所選功課迴向給祈福對象的父母。",
  },
  {
    id: "exam",
    title: "金榜題名卡（考生加持卡）",
    shortTitle: "金榜題名卡",
    description: "祈求考試順利、金榜題名。",
    period: "常態申請",
    image: "/foqicard/cards/prayer-templates/exam-2026.webp",
    accent: "blue",
    type: "merit-choice",
    meritOptions: commonMeritOptions,
    dedication: "所選功課迴向給祈福對象的冤親債主。",
  },
  {
    id: "career",
    title: "事業加持卡",
    shortTitle: "事業加持卡",
    description: "祈求事業順利，工作穩定發展。",
    period: "常態申請",
    image: "/foqicard/cards/prayer-templates/career-2026.webp",
    accent: "terracotta",
    type: "merit-choice",
    meritOptions: commonMeritOptions,
    dedication: "所選功課迴向給祈福對象的冤親債主。",
  },
  {
    id: "health",
    title: "藥師佛平安健康卡",
    shortTitle: "平安健康卡",
    description: "祈求身體健康、平安吉祥。",
    period: "常態申請",
    image: "/foqicard/cards/prayer-templates/health-2026.webp",
    accent: "sage",
    type: "merit-choice",
    meritOptions: [
      ...commonMeritOptions,
      { id: "heart-sutra", text: "心經一部" },
      {
        id: "medicine-buddha-1080",
        text: "南無藥師琉璃光如來聖號（或南無消災延壽藥師佛聖號）1080 遍",
      },
      { id: "medicine-sutra", text: "藥師經一部" },
      { id: "medicine-dharani-108", text: "藥師灌頂真言 108 遍" },
    ],
    dedication: "所選功課迴向給祈福對象的冤親債主。",
  },
  {
    id: "deceased",
    title: "故亡親友祈福卡",
    shortTitle: "故亡親友祈福卡",
    description: "為故亡親友祈福超薦往生。",
    period: "常態申請",
    image: "/foqicard/cards/deceased-templates/deceased-amitabha.webp",
    accent: "gold",
    type: "merit-choice",
    meritOptions: commonMeritOptions,
    dedication: "所選功課迴向給故亡祈福對象。",
  },
  {
    id: "karmic-relief",
    title: "地藏王菩薩業障減輕加持卡",
    shortTitle: "業障減輕加持卡",
    description: "祈求全球疫情、台灣地震、災難減輕化小化無。",
    period: "常態申請",
    image: "/foqicard/cards/prayer-templates/karmic-relief-2026.webp",
    accent: "lotus",
    type: "daily-chant",
    meritOptions: [],
    dedication:
      "功課請自行迴向或交給當家師父迴向；祈求全球疫情、台灣地震、災難減輕化小化無。",
  },
  {
    id: "repentance",
    title: "懺悔法門祈福卡",
    shortTitle: "懺悔法門祈福卡",
    description: "以懺悔、感恩、發願之心，持續修持懺悔法門。",
    period: "非常態申請",
    image: "/foqicard/cards/repentance-templates/repentance-2026.webp",
    accent: "rose",
    type: "completed-month",
    meritOptions: [],
    dedication: "請依所修懺悔法門的迴向文辦理。",
  },
] as const satisfies readonly PrayerCardDefinition[];

export function getPrayerCard(id: string | undefined) {
  return prayerCards.find((card) => card.id === id);
}
