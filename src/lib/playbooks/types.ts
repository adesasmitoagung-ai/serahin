/**
 * A playbook is the vertical-specific layer on top of the shared platform: the questions the
 * client's team answers (intake) and the dated steps toward a goal date. Data lives in generic
 * tables (intake_answers, playbook_progress, contacts); only this definition differs per vertical.
 */
export type QuestionType = "text" | "textarea" | "number" | "money" | "date" | "time" | "lines" | "choice" | "multi" | "phone";

export type Question = {
  key: string;
  group: string;
  label: string;
  help?: string;
  type: QuestionType;
  options?: string[];
  placeholder?: string;
  /** Launch cannot run well without it. */
  critical?: boolean;
  /** Answer needed by this date (YYYY-MM-DD). */
  due?: string;
  /** AI employee ids (src/lib/team.ts) that use this answer: shown so the client sees why it matters. */
  usedBy: string[];
  /** Default prefilled answer (still shown as unanswered until saved). */
  suggest?: string;
};

export type Step = {
  key: string;
  /** Days relative to the goal date (negative = before). */
  day: number;
  title: string;
  detail: string;
  /** "tim" = client's team, "ai" = AI employees, "bersama" = both. */
  owner: "tim" | "ai" | "bersama";
  agent?: string;
};

export type Playbook = {
  id: string;
  name: string;
  goalLabel: string;
  groups: { id: string; title: string; why: string }[];
  questions: Question[];
  steps: Step[];
  moments: { date: string; label: string; idea: string }[];
  /** Big-picture phases; `until` is days relative to the goal date (null = open-ended). */
  phases: { title: string; when: string; until: number | null; items: string[] }[];
  /** What the AI team replaces and how much client time it needs (shown to justify the value). */
  value: { equals: string; equalsDetail: string; clientTime: string; clientTimeDetail: string };
};
