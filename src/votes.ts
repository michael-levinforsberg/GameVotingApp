export type Day = "friday" | "saturday";

export type Likelihood =
  | "lessLikely"
  | "maybe"
  | "probably"
  | "certain";

export type Person = {
  name: string;
  friday: Likelihood | null;
  saturday: Likelihood | null;
  unavailable: boolean;
};

export type DayVote = {
  name: string;
  likelihood: Likelihood;
};

export type Result =
  | { type: "friday"; names: string[] }
  | { type: "saturday"; names: string[] }
  | { type: "waiting" };

export type StoredVotes = {
  weekId: string;
  people: Person[];
};

/** Slider choice for a day. "none" (0%) means the person can't play that day. */
export type DayChoice = "none" | Likelihood;

export const LIKELIHOOD_OPTIONS = [
  "lessLikely",
  "maybe",
  "probably",
  "certain",
] as const satisfies readonly Likelihood[];

export const DAY_CHOICES = [
  "none",
  ...LIKELIHOOD_OPTIONS,
] as const satisfies readonly DayChoice[];

export const DAY_CHOICE_LABELS: Record<DayChoice, string> = {
  none: "0%",
  lessLikely: "Mindre troligt",
  maybe: "Kanske",
  probably: "Förmodligen",
  certain: "100%",
};

export const LIKELIHOOD_LABELS: Record<Likelihood, string> = DAY_CHOICE_LABELS;

export const SLIDER_MAX = DAY_CHOICES.length - 1;

export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

export function namesMatch(a: string, b: string): boolean {
  return a.localeCompare(b, "sv", { sensitivity: "accent" }) === 0;
}

export function findPerson(people: Person[], name: string): Person | undefined {
  return people.find((person) => namesMatch(person.name, name));
}

export function sliderFromChoice(value: DayChoice | null): number {
  return DAY_CHOICES.indexOf(value ?? "none");
}

export function choiceFromSlider(value: number): DayChoice {
  const index = Math.min(SLIDER_MAX, Math.max(0, Math.round(value)));
  return DAY_CHOICES[index];
}

export function likelihoodFromChoice(choice: DayChoice): Likelihood | null {
  return choice === "none" ? null : choice;
}

export function fillPercentFromSlider(value: number): number {
  return (Math.min(SLIDER_MAX, Math.max(0, value)) / SLIDER_MAX) * 100;
}

export function isDay(value: unknown): value is Day {
  return value === "friday" || value === "saturday";
}

export function isLikelihood(value: unknown): value is Likelihood {
  return (LIKELIHOOD_OPTIONS as readonly string[]).includes(value as string);
}

export function isDayChoice(value: unknown): value is DayChoice {
  return (DAY_CHOICES as readonly string[]).includes(value as string);
}

export function formatDayBadge(name: string, likelihood: Likelihood): string {
  return `${name}: ${LIKELIHOOD_LABELS[likelihood]}`;
}

export function dayVotes(people: Person[], day: Day): DayVote[] {
  return people.flatMap((person) => {
    const likelihood = person[day];
    if (person.unavailable || likelihood === null) return [];
    return [{ name: person.name, likelihood }];
  });
}

export function votersFor(people: Person[], day: Day): string[] {
  return dayVotes(people, day).map((vote) => vote.name);
}

export function unavailableVoters(people: Person[]): string[] {
  return people.filter((person) => person.unavailable).map((person) => person.name);
}

export function sliderStrength(votes: DayVote[]): number {
  return votes.reduce(
    (sum, vote) => sum + sliderFromChoice(vote.likelihood),
    0,
  );
}

export function tally(people: Person[]): Result {
  const fridayVotes = dayVotes(people, "friday");
  const saturdayVotes = dayVotes(people, "saturday");
  const fridayCount = fridayVotes.length;
  const saturdayCount = saturdayVotes.length;

  if (Math.max(fridayCount, saturdayCount) < 2) {
    return { type: "waiting" };
  }

  if (fridayCount > saturdayCount) {
    return { type: "friday", names: fridayVotes.map((vote) => vote.name) };
  }

  if (saturdayCount > fridayCount) {
    return { type: "saturday", names: saturdayVotes.map((vote) => vote.name) };
  }

  const fridayStrength = sliderStrength(fridayVotes);
  const saturdayStrength = sliderStrength(saturdayVotes);

  if (fridayStrength > saturdayStrength) {
    return { type: "friday", names: fridayVotes.map((vote) => vote.name) };
  }

  if (saturdayStrength > fridayStrength) {
    return { type: "saturday", names: saturdayVotes.map((vote) => vote.name) };
  }

  return { type: "waiting" };
}

/**
 * Saves one person's vote for the whole weekend. Choosing 0% on both days
 * puts the person in the "can't play at all" list instead.
 */
export function castVote(
  people: Person[],
  name: string,
  friday: DayChoice,
  saturday: DayChoice,
): Person[] {
  const fridayLikelihood = likelihoodFromChoice(friday);
  const saturdayLikelihood = likelihoodFromChoice(saturday);
  const unavailable = fridayLikelihood === null && saturdayLikelihood === null;
  const next: Person = {
    name,
    friday: fridayLikelihood,
    saturday: saturdayLikelihood,
    unavailable,
  };

  const existing = findPerson(people, name);
  if (!existing) return [...people, next];
  return people.map((person) => (person === existing ? next : person));
}

/** The slider positions a returning voter should see for their saved vote. */
export function choicesFor(
  people: Person[],
  name: string,
): { friday: DayChoice; saturday: DayChoice } | null {
  const person = findPerson(people, name);
  if (!person) return null;
  if (person.unavailable) return { friday: "none", saturday: "none" };
  return {
    friday: person.friday ?? "none",
    saturday: person.saturday ?? "none",
  };
}

export function mondayOfWeek(date: Date): Date {
  const local = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = local.getDay();
  const daysSinceMonday = day === 0 ? 6 : day - 1;
  local.setDate(local.getDate() - daysSinceMonday);
  return local;
}

const SWEDISH_MONTHS = [
  "januari",
  "februari",
  "mars",
  "april",
  "maj",
  "juni",
  "juli",
  "augusti",
  "september",
  "oktober",
  "november",
  "december",
];

/** "25 september" for this week's Friday or Saturday. */
export function weekendDateLabel(day: Day, date: Date = new Date()): string {
  const target = mondayOfWeek(date);
  target.setDate(target.getDate() + (day === "friday" ? 4 : 5));
  return `${target.getDate()} ${SWEDISH_MONTHS[target.getMonth()]}`;
}

export function weekId(date: Date = new Date()): string {
  const monday = mondayOfWeek(date);
  const year = monday.getFullYear();
  const month = String(monday.getMonth() + 1).padStart(2, "0");
  const day = String(monday.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function votesForCurrentWeek(
  stored: unknown,
  now: Date = new Date(),
): StoredVotes {
  const currentWeek = weekId(now);

  if (Array.isArray(stored)) {
    return { weekId: currentWeek, people: parsePeople(stored) };
  }

  if (stored && typeof stored === "object" && "people" in stored) {
    const record = stored as { weekId?: unknown; people?: unknown };
    const storedWeek = typeof record.weekId === "string" ? record.weekId : "";
    const people = Array.isArray(record.people) ? parsePeople(record.people) : [];

    if (storedWeek !== currentWeek) {
      return { weekId: currentWeek, people: [] };
    }

    return { weekId: currentWeek, people };
  }

  return { weekId: currentWeek, people: [] };
}

function parsePeople(entries: unknown[]): Person[] {
  return entries.flatMap((entry) => {
    if (!entry || typeof entry !== "object") return [];
    const record = entry as Record<string, unknown>;
    const name = typeof record.name === "string" ? normalizeName(record.name) : "";
    if (!name) return [];

    return [
      {
        name,
        friday: toLikelihood(record.friday),
        saturday: toLikelihood(record.saturday),
        unavailable: record.unavailable === true,
      },
    ];
  });
}

function toLikelihood(value: unknown): Likelihood | null {
  if (isLikelihood(value)) return value;

  // Older saves used "Mirakel" (and before that "unlikely") as the lowest
  // yes-vote. 0% now means "can't play", so keep them as the lowest yes.
  if (value === "miracle" || value === "unlikely") return "lessLikely";

  if (typeof value === "number" && !Number.isNaN(value)) {
    const index = Math.round((value / 100) * (LIKELIHOOD_OPTIONS.length - 1));
    return LIKELIHOOD_OPTIONS[Math.min(LIKELIHOOD_OPTIONS.length - 1, Math.max(0, index))];
  }

  return null;
}
