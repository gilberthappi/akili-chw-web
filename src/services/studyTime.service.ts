import api from "./api";
import { formatDurationMinutes } from "@/utils/formats/duration";

export type StudyPeriod = "morning" | "afternoon" | "evening" | "night";

/** Minutes, split by how the learner studied. `supervised` = `meeting` + `group` + `nearby`. */
export interface StudySplit {
  self: number;
  supervised: number;
  meeting: number;
  group: number;
  nearby: number;
}

export interface StudyStats {
  range: { from: string; to: string; days: number };
  groupMinLearners: number;
  nearbyMeters: number;
  totals: StudySplit & {
    total: number;
    activeDays: number;
    avgPerActiveDay: number;
    supervisedShare: number;
  };
  byHour: ({ hour: number } & StudySplit)[];
  byWeekday: ({ weekday: string } & StudySplit)[];
  byPeriod: { period: StudyPeriod; label: string; minutes: number; share: number }[];
  daily: ({ date: string } & StudySplit)[];
  preferred: {
    period: StudyPeriod | null;
    periodLabel: string | null;
    hour: number | null;
    weekday: string | null;
  };
}

export interface StudyOverview extends StudyStats {
  learners: { inScope: number; active: number; avgMinutesPerActive: number };
  learnersByPeriod: { period: StudyPeriod; label: string; learners: number }[];
  learnersByMode: { selfPaced: number; supervised: number };
}

export const getStudentStudyTime = async (
  studentId: string,
  days: number,
): Promise<{ data: StudyStats }> =>
  (await api.get(`/study-time/students/${studentId}`, { params: { days } })).data;

/** `filterQs` is the dashboard filter query string without a leading `?`. */
export const getStudyTimeOverview = async (
  filterQs: string,
  days: number,
): Promise<{ data: StudyOverview }> => {
  const qs = filterQs ? `${filterQs}&days=${days}` : `days=${days}`;
  return (await api.get(`/study-time/overview?${qs}`)).data;
};

export const formatStudyMinutes = (minutes: number): string =>
  formatDurationMinutes(minutes);

export const formatHourRange = (hour: number | null): string =>
  hour === null ? "—" : `${String(hour).padStart(2, "0")}:00–${String((hour + 1) % 24).padStart(2, "0")}:00`;
