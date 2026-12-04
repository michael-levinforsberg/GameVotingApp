import {
  castVote,
  isDayChoice,
  normalizeName,
  votesForCurrentWeek,
  weekId,
  type StoredVotes,
} from "../src/votes";

export interface Env {
  ASSETS: Fetcher;
  VOTES: KVNamespace;
}

const STATE_KEY = "state";

/** Reads the stored votes, starting a fresh week when the stored one is old. */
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
  if (pathname !== "/api/votes") {
    return json({ error: "Hittades inte." }, 404);
  }

  if (request.method === "GET") {
    return json(await readState(env));
  }

  if (request.method === "POST") {
    const body = await parseBody(request);
    const name = typeof body.name === "string" ? normalizeName(body.name) : "";
    if (!name || !isDayChoice(body.friday) || !isDayChoice(body.saturday)) {
      return json({ error: "Ogiltig röst." }, 400);
    }

    const current = await readState(env);
    return json(
      await writeState(env, castVote(current.people, name, body.friday, body.saturday)),
    );
  }

  return json({ error: "Hittades inte." }, 404);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith("/api/")) {
      try {
        return await handleApi(request, env, url.pathname);
      } catch {
        return json({ error: "Kunde inte spara rösten." }, 500);
      }
    }

    return env.ASSETS.fetch(request);
  },
};
