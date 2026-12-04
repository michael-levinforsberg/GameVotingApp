import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import {
  castVote,
  votesForCurrentWeek,
  weekId,
  type DayChoice,
  type StoredVotes,
} from "../src/votes.ts";

const filePath = join(process.cwd(), "data", "votes.json");

let queue: Promise<unknown> = Promise.resolve();

function withLock<T>(fn: () => T): Promise<T> {
  const run = queue.then(fn, fn);
  queue = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function readRaw(): unknown {
  try {
    return JSON.parse(readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function writeState(state: StoredVotes): void {
  mkdirSync(dirname(filePath), { recursive: true });
  writeFileSync(filePath, `${JSON.stringify(state, null, 2)}\n`);
}

function currentState(): StoredVotes {
  const next = votesForCurrentWeek(readRaw());
  writeState(next);
  return next;
}

export function getVotes(): Promise<StoredVotes> {
  return withLock(currentState);
}

export function applyVote(
  name: string,
  friday: DayChoice,
  saturday: DayChoice,
): Promise<StoredVotes> {
  return withLock(() => {
    const current = currentState();
    const next = {
      weekId: weekId(),
      people: castVote(current.people, name, friday, saturday),
    };
    writeState(next);
    return next;
  });
}
