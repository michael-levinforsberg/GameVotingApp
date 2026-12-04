import { type DayChoice, type Person, type StoredVotes } from "./votes";

async function readVotes(response: Response): Promise<Person[]> {
  if (!response.ok) {
    throw new Error("vote-request-failed");
  }

  const data = (await response.json()) as StoredVotes;
  return Array.isArray(data.people) ? data.people : [];
}

export async function fetchPeople(): Promise<Person[]> {
  return readVotes(await fetch("/api/votes"));
}

export async function submitVote(
  name: string,
  friday: DayChoice,
  saturday: DayChoice,
): Promise<Person[]> {
  return readVotes(
    await fetch("/api/votes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, friday, saturday }),
    }),
  );
}
