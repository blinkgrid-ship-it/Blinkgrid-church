import { churchSettings, isDefaultChurch } from "../church/settings";
import { getPlans, planById } from "./activePlans";
import { daysSince, todayKey, type ChosenPlan } from "./planStore";
import { readingPath, type Reading } from "./plans";

import { localDate } from "../church/planToday";
import { seasonalReading } from "./seasonalReading";

export function currentPlanDay(chosen: ChosenPlan | null, now = new Date()) {
  const seasonalPlan = getPlans().find((plan) => plan.type === "seasonal-daily-verse");
  if (seasonalPlan) {
    const date = localDate(now, churchSettings.timeZone ?? "UTC");
    const reading = seasonalReading(date);
    return { plan: seasonalPlan, scheduled: undefined, index: -1, date, readings: reading ? [reading] : undefined };
  }
  const scheduledPlan = getPlans().find((plan) => plan.schedule);
  const scheduled = scheduledPlan?.schedule;
  const plan = scheduledPlan ?? planById(chosen?.planId);
  const date = scheduled?.today.date ?? todayKey();
  const index = scheduled
    ? (scheduled.today.dayNumber ?? 0) - 1
    : chosen ? Math.max(0, daysSince(chosen.start, date)) : -1;
  return { plan, scheduled, index, date, readings: plan?.days[index] };
}

export function assignmentDay(planId: string, date: string) {
  return JSON.stringify([planId, date]);
}

export function completionKey(day: string, reading: Reading) {
  return `blinkgrid-church.daily.read.v1:${JSON.stringify([churchSettings.address, day, readingPath(reading)])}`;
}

export function assignmentPath(day: string, reading: Reading) {
  const [path, query] = readingPath(reading).split("?");
  const params = new URLSearchParams(query);
  params.set("assignment", day);
  const testHost = new URLSearchParams(window.location.search).get("churchHost");
  if (testHost) params.set("churchHost", testHost);
  return `${path}?${params}`;
}

export function assignedReading(chosen: ChosenPlan | null, reading: Reading, day: string | null) {
  if (isDefaultChurch || !day) return undefined;
  const { plan, date, readings } = currentPlanDay(chosen);
  if (!plan || day !== assignmentDay(plan.id, date)) return undefined;
  return readings?.find((assigned) => readingPath(assigned) === readingPath(reading));
}
