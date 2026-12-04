import {
  isDay,
  isLikelihood,
  normalizeName,
  removeDayVote,
  removeUnavailable,
  voteForDay,
  voteUnavailable,
  votesForCurrentWeek,
  weekId,
  type StoredVotes,
} from "../src/votes";

export interface Env {
  ASSETS: Fetcher;
  VOTES: KVNamespace;
}

const STATE_KEY = "state";

async function readState(env: Env): Promise<StoredVotes> {
  const raw = await env.VOTES.get(STATE_KEY, "json");
  const next = votesForCurrentWeek(raw);
  await env.VOTES.put(STATE_KEY, JSON.stringify(next));
  return next;
}

async function writeState(env: Env, people: StoredVotes["people"]): Promise<StoredVotes> {
  const next = { weekId: weekId(), people };
  await env.VOTES.put(STATE_KEY, JSON.stringify(next));
  return next;
}

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status });
}

async function parseBody(request: Request): Promise<Record<string, unknown>> {
  const raw = await request.text();
  if (!raw.trim()) return {};
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("invalid-json");
  }
  return parsed as Record<string, unknown>;
}

async function handleApi(request: Request, env: Env, pathname: string): Promise<Response> {
  if (request.method === "GET" && pathname === "/api/votes") {
    return json(await readState(env));
  }

  if (request.method === "POST" && pathname === "/api/votes/day") {
    const body = await parseBody(request);
    const name = typeof body.name === "string" ? normalizeName(body.name) : "";
    if (!name || !isDay(body.day) || !isLikelihood(body.likelihood)) {
      return json({ error: "Ogiltig röst." }, 400);
    }

    const current = await readState(env);
    return json(await writeState(env, voteForDay(current.people, name, body.day, body.likelihood)));
  }

  if (request.method === "DELETE" && pathname === "/api/votes/day") {
    const body = await parseBody(request);
    const name = typeof body.name === "string" ? normalizeName(body.name) : "";
    if (!name || !isDay(body.day)) {
      return json({ error: "Ogiltig röst." }, 400);
    }

    const current = await readState(env);
    return json(await writeState(env, removeDayVote(current.people, name, body.day)));
  }

  if (request.method === "POST" && pathname === "/api/votes/unavailable") {
    const body = await parseBody(request);
    const name = typeof body.name === "string" ? normalizeName(body.name) : "";
    if (!name) {
      return json({ error: "Ogiltig röst." }, 400);
    }

    const current = await readState(env);
    return json(await writeState(env, voteUnavailable(current.people, name)));
  }

  if (request.method === "DELETE" && pathname === "/api/votes/unavailable") {
    const body = await parseBody(request);
    const name = typeof body.name === "string" ? normalizeName(body.name) : "";
    if (!name) {
      return json({ error: "Ogiltig röst." }, 400);
    }

    const current = await readState(env);
    return json(await writeState(env, removeUnavailable(current.people, name)));
  }

  return json({ error: "Hittades inte." }, 404);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    try {
      if (url.pathname.startsWith("/api/votes")) {
        return await handleApi(request, env, url.pathname);
      }
    } catch {
      return json({ error: "Kunde inte spara rösten." }, 500);
    }

    return env.ASSETS.fetch(request);
  },
};
