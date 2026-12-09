export type PrayerRequestClock = {
  now: Date;
  isSimulation: boolean;
};

const PRAYER_CARD_TEST_DATE = "2026-12-01";
const SIMULATED_REPENTANCE_NOW = new Date("2026-12-01T12:00:00+08:00");

export function getPrayerRequestClock(
  cardId: string,
  realNow: Date = new Date()
): PrayerRequestClock {
  const isSimulationEnabled =
    process.env.NODE_ENV === "development" &&
    process.env.PRAYER_CARD_TEST_DATE === PRAYER_CARD_TEST_DATE &&
    cardId === "repentance";

  if (isSimulationEnabled) {
    return {
      now: new Date(SIMULATED_REPENTANCE_NOW),
      isSimulation: true,
    };
  }

  return {
    now: realNow,
    isSimulation: false,
  };
}
