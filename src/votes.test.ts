import assert from "node:assert/strict";
import { test } from "node:test";
import {
  castVote,
  choiceFromSlider,
  choicesFor,
  dayVotes,
  formatDayBadge,
  sliderFromChoice,
  tally,
  unavailableVoters,
  votersFor,
  votesForCurrentWeek,
  weekendDateLabel,
  weekId,
  type DayChoice,
  type Person,
} from "./votes.ts";

function vote(
  people: Person[],
  name: string,
  friday: DayChoice,
  saturday: DayChoice = "none",
): Person[] {
  return castVote(people, name, friday, saturday);
}

test("one vote covers both days", () => {
  const people = vote([], "Mia", "maybe", "certain");
  assert.deepEqual(dayVotes(people, "friday"), [{ name: "Mia", likelihood: "maybe" }]);
  assert.deepEqual(dayVotes(people, "saturday"), [
    { name: "Mia", likelihood: "certain" },
  ]);
  assert.deepEqual(unavailableVoters(people), []);
});

test("0% on one day leaves that day without a vote", () => {
  const people = vote([], "Alex", "certain", "none");
  assert.deepEqual(votersFor(people, "friday"), ["Alex"]);
  assert.deepEqual(votersFor(people, "saturday"), []);
  assert.deepEqual(unavailableVoters(people), []);
});

test("0% on both days puts the name in the can't-play list", () => {
  const people = vote([], "Kim", "none", "none");
  assert.deepEqual(unavailableVoters(people), ["Kim"]);
  assert.deepEqual(votersFor(people, "friday"), []);
  assert.deepEqual(votersFor(people, "saturday"), []);
});

test("voting again replaces the earlier vote instead of duplicating the name", () => {
  let people = vote([], "Kim", "none", "none");
  people = vote(people, "kim", "probably", "none");
  assert.equal(people.length, 1);
  assert.equal(people[0]?.name, "kim");
  assert.equal(people[0]?.unavailable, false);
  assert.deepEqual(votersFor(people, "friday"), ["kim"]);

  people = vote(people, "Kim", "none", "none");
  assert.deepEqual(votersFor(people, "friday"), []);
  assert.deepEqual(unavailableVoters(people), ["Kim"]);
});

test("returning voters get their saved slider positions", () => {
  let people = vote([], "Mia", "none", "maybe");
  people = vote(people, "Kim", "none", "none");
  assert.deepEqual(choicesFor(people, "mia"), { friday: "none", saturday: "maybe" });
  assert.deepEqual(choicesFor(people, "Kim"), { friday: "none", saturday: "none" });
  assert.equal(choicesFor(people, "Nobody"), null);
});

test("results show the day with more votes", () => {
  let people = vote([], "A", "maybe");
  people = vote(people, "B", "maybe");
  people = vote(people, "C", "none", "maybe");

  assert.deepEqual(tally(people), { type: "friday", names: ["A", "B"] });
});

test("results wait until a day has at least two votes", () => {
  assert.equal(tally([]).type, "waiting");
  assert.equal(tally(vote([], "A", "certain")).type, "waiting");

  let tiedOnce = vote([], "A", "certain");
  tiedOnce = vote(tiedOnce, "B", "none", "certain");
  assert.equal(tally(tiedOnce).type, "waiting");
});

test("people who can't play don't count toward a day", () => {
  let people = vote([], "A", "certain");
  people = vote(people, "B", "none", "none");
  people = vote(people, "C", "none", "none");
  assert.equal(tally(people).type, "waiting");
});

test("a tied vote count is broken by slider strength toward 100%", () => {
  let people = vote([], "A", "certain");
  people = vote(people, "B", "maybe");
  people = vote(people, "C", "none", "maybe");
  people = vote(people, "D", "none", "lessLikely");

  assert.deepEqual(tally(people), { type: "friday", names: ["A", "B"] });
});

test("results wait when vote count and slider strength are both tied", () => {
  let people = vote([], "A", "certain");
  people = vote(people, "B", "lessLikely");
  people = vote(people, "C", "none", "maybe");
  people = vote(people, "D", "none", "probably");

  assert.equal(tally(people).type, "waiting");
});

test("slider snaps to the five labeled options with 0% leftmost", () => {
  assert.equal(choiceFromSlider(0), "none");
  assert.equal(choiceFromSlider(1), "lessLikely");
  assert.equal(choiceFromSlider(2), "maybe");
  assert.equal(choiceFromSlider(3), "probably");
  assert.equal(choiceFromSlider(4), "certain");
  assert.equal(sliderFromChoice(null), 0);
  assert.equal(sliderFromChoice("certain"), 4);
});

test("day badges include the chosen slider option", () => {
  assert.equal(formatDayBadge("Alex", "lessLikely"), "Alex: Mindre troligt");
  assert.equal(formatDayBadge("Alex", "maybe"), "Alex: Kanske");
  assert.equal(formatDayBadge("Alex", "probably"), "Alex: Förmodligen");
  assert.equal(formatDayBadge("Alex", "certain"), "Alex: 100%");
});

test("old 'Mirakel' votes are kept as the lowest yes-vote", () => {
  const next = votesForCurrentWeek(
    {
      weekId: "2026-09-07",
      people: [{ name: "Alex", friday: "miracle", saturday: null, unavailable: false }],
    },
    new Date(2026, 8, 10),
  );
  assert.equal(next.people[0]?.friday, "lessLikely");
});

test("card dates are this week's Friday and Saturday", () => {
  assert.equal(weekendDateLabel("friday", new Date(2026, 8, 21)), "25 september");
  assert.equal(weekendDateLabel("saturday", new Date(2026, 8, 24)), "26 september");
  assert.equal(weekendDateLabel("saturday", new Date(2026, 8, 27)), "26 september");
});

test("week ids start on Monday", () => {
  assert.equal(weekId(new Date(2026, 8, 7)), "2026-09-07");
  assert.equal(weekId(new Date(2026, 8, 9)), "2026-09-07");
  assert.equal(weekId(new Date(2026, 8, 6)), "2026-08-31");
});

test("keeps votes during the same week", () => {
  const stored = {
    weekId: "2026-09-07",
    people: [{ name: "Alex", friday: "certain", saturday: null, unavailable: false }],
  };

  const next = votesForCurrentWeek(stored, new Date(2026, 8, 10));
  assert.equal(next.weekId, "2026-09-07");
  assert.equal(next.people[0]?.name, "Alex");
});

test("clears votes when a new week starts on Monday", () => {
  const stored = {
    weekId: "2026-08-31",
    people: [{ name: "Alex", friday: "certain", saturday: null, unavailable: false }],
  };

  const next = votesForCurrentWeek(stored, new Date(2026, 8, 7));
  assert.equal(next.weekId, "2026-09-07");
  assert.deepEqual(next.people, []);
});
