import { DurableObject } from "cloudflare:workers";
import {
  castVote,
  isDayChoice,
  normalizeName,
  votesForCurrentWeek,
  weekId,
  type DayChoice,
  type StoredVotes,
} from "../src/votes";

export interface Env {
  ASSETS: Fetcher;
  /** Old vote storage. Only read once, to move existing votes into VoteStore. */
  VOTES: KVNamespace;
  VOTE_STORE: DurableObjectNamespace<VoteStore>;
}

const STATE_KEY = "state";

/**
 * Holds all votes in one strongly consistent place. A Durable Object handles
 * one request at a time, so two votes can never overwrite each other (KV is
 * eventually consistent and lost votes when reads were stale).
 */
export class VoteStore extends DurableObject<Env> {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    void ctx.blockConcurrencyWhile(async () => {
      if ((await ctx.storage.get(STATE_KEY)) !== undefined) return;
      const legacy = await env.VOTES.get(STATE_KEY, "json");
      await ctx.storage.put(STATE_KEY, votesForCurrentWeek(legacy));
    });
  }

  /** Read-only: the weekly reset is worked out on read, nothing is written. */
  async getVotes(): Promise<StoredVotes> {
    return votesForCurrentWeek(await this.ctx.storage.get(STATE_KEY));
  }

  async vote(name: string, friday: DayChoice, saturday: DayChoice): Promise<StoredVotes> {
    const current = await this.getVotes();
    const next: StoredVotes = {
      weekId: weekId(),
      people: castVote(current.people, name, friday, saturday),
    };
    await this.ctx.storage.put(STATE_KEY, next);
    return next;
  }
}

function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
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

  const store = env.VOTE_STORE.get(env.VOTE_STORE.idFromName("votes"));

  if (request.method === "GET") {
    return json(await store.getVotes());
  }

  if (request.method === "POST") {
    const body = await parseBody(request);
    const name = typeof body.name === "string" ? normalizeName(body.name) : "";
    if (!name || !isDayChoice(body.friday) || !isDayChoice(body.saturday)) {
      return json({ error: "Ogiltig röst." }, 400);
    }

    return json(await store.vote(name, body.friday, body.saturday));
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
