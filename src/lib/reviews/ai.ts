/*
 * AI providers, tried in order: Google Gemini, then any OpenAI-compatible provider set with
 * AI_BASE_URL. Both speak the OpenAI-style /chat/completions request.
 *
 *   GEMINI_API_KEY  (+ optional GEMINI_MODEL)   https://aistudio.google.com/apikey
 *   AI_BASE_URL + AI_API_KEY + AI_MODEL         any other OpenAI-compatible provider
 *
 * Gemini's model is picked automatically: the account's model list is read once per server
 * instance and the newest Flash-Lite model goes first (fast), then the newest Flash (each model has its
 * own free daily limit, so when one is used up the next one answers). GEMINI_MODEL, if set, is
 * tried before those. A model that answers "not found" or "quota used up" is skipped.
 */

interface Provider {
  name: string;
  url: string;
  key: string;
  models: string[] | (() => Promise<string[]>);
}

const GEMINI_FALLBACK = ["gemini-2.5-flash-lite", "gemini-2.5-flash"];
let geminiList: string[] | null = null;

/** The account's Gemini text models, best first: newest Flash, then newest Flash-Lite. */
async function geminiModels(key: string): Promise<string[]> {
  const preferred = process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL] : [];
  if (!geminiList) {
    try {
      const res = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1000", {
        headers: { "x-goog-api-key": key },
        signal: AbortSignal.timeout(8_000),
      });
      const data = (await res.json()) as { models?: { name: string; supportedGenerationMethods?: string[] }[] };
      const ids = (data.models ?? [])
        .filter((m) => m.supportedGenerationMethods?.includes("generateContent"))
        .map((m) => m.name.replace(/^models\//, ""))
        .filter((id) => /^gemini-\d+(\.\d+)?-flash(-lite)?$/.test(id));
      const version = (id: string) => parseFloat(id.match(/gemini-(\d+(?:\.\d+)?)/)?.[1] ?? "0");
      const newest = (a: string, b: string) => version(b) - version(a);
      const flash = ids.filter((id) => !id.endsWith("-lite")).sort(newest);
      const lite = ids.filter((id) => id.endsWith("-lite")).sort(newest);
      // Flash-Lite first: answers in a few seconds and is rarely "busy"; Flash as the backup.
      if (flash.length || lite.length) geminiList = [...lite.slice(0, 2), ...flash.slice(0, 2)];
      console.log(`[ai] Gemini models: ${(geminiList ?? GEMINI_FALLBACK).join(", ")}`);
    } catch (e) {
      console.error("[ai] could not list Gemini models", e instanceof Error ? e.message : e);
    }
  }
  return [...new Set([...preferred, ...(geminiList ?? GEMINI_FALLBACK)])];
}

export function providers(): Provider[] {
  const out: Provider[] = [];
  const gemini = process.env.GEMINI_API_KEY;
  if (gemini) {
    out.push({
      name: "Gemini",
      url: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
      key: gemini,
      models: () => geminiModels(gemini),
    });
  }
  if (process.env.AI_BASE_URL && process.env.AI_API_KEY && process.env.AI_MODEL) {
    out.push({
      name: "Custom",
      url: `${process.env.AI_BASE_URL.replace(/\/$/, "")}/chat/completions`,
      key: process.env.AI_API_KEY,
      models: [process.env.AI_MODEL],
    });
  }
  return out;
}

export const providerNames = () => providers().map((p) => p.name);

export function replyProvider(): Provider | undefined {
  const { REPLY_AI_API_KEY: key, REPLY_AI_MODEL: model, REPLY_AI_BASE_URL: base } = process.env;
  if (!key || !model) return undefined;
  const url = base || "https://generativelanguage.googleapis.com/v1beta/openai";
  // On Gemini, the set model goes first, then the newest Flash models on the account: Google retires
  // old names, and a retired REPLY_AI_MODEL had quietly sent every review the backup reply.
  const models = base ? [model] : async () => [...new Set([model, ...(await geminiModels(key))])];
  return { name: "Review replies", key, url: `${url.replace(/\/$/, "")}/chat/completions`, models };
}

/** Models that answered "not found" are remembered for this server instance and skipped. */
const missing = new Set<string>();
/** Models that were busy or out of quota, skipped until the time stored here. */
const restingUntil = new Map<string, number>();

/** Pulls the first JSON object out of a model reply (some models wrap it in ``` fences). */
function parseJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("no JSON in reply");
  return JSON.parse(text.slice(start, end + 1));
}

/**
 * Asks each provider/model in turn for a JSON reply and returns the first one that parses and
 * passes `accept`. Returns null when none is configured or all fail (quota, outage, bad output).
 */
export async function askJson<T>(
  system: string,
  user: string,
  accept: (v: unknown) => T | null,
  reply?: { provider: Provider; signal: AbortSignal; onProblem?: (problem: string) => void },
  /** Give up (return null) once this time (ms since epoch) is near, so a caller can fall back in time. */
  deadline?: number,
): Promise<{ value: T; provider: string } | null> {
  for (const p of reply ? [reply.provider] : providers()) {
    const models = typeof p.models === "function" ? await p.models() : p.models;
    for (const model of models) {
      const id = `${p.name}:${model}`;
      const left = deadline ? deadline - Date.now() : Infinity;
      if (left < 3_000) return null;
      if (missing.has(id) || (restingUntil.get(id) ?? 0) > Date.now()) {
        reply?.onProblem?.(missing.has(id) ? "The AI service answered HTTP 404 (no such model: check REPLY_AI_MODEL)." : "The AI's limit is used up for a few minutes.");
        continue;
      }
      try {
        const payload: Record<string, unknown> = {
          model,
          temperature: 0.8,
          // Room for ten detailed drafts plus a little thinking; caps a runaway reply. A review reply
          // needs room too: Gemini's thinking counts against this, and at 800 it used it all up, so
          // the answer came back empty and every review got the backup reply.
          max_tokens: reply ? 3000 : 4000,
          messages: [
            { role: "system", content: system },
            { role: "user", content: user },
          ],
        };
        // gpt-oss "thinks" before answering, and those hidden tokens are billed as output.
        // Writing short reviews needs very little of it.
        // Gemini "thinks" too; reviews need little of it, and less thinking answers faster.
        if (/gpt-oss/.test(model)) {
          payload.reasoning_effort = "low";
          payload.include_reasoning = false;
        } else if (/gemini/.test(model)) {
          // A short reply needs no thinking; Flash models can switch it off, Pro ones can't.
          payload.reasoning_effort = reply && /flash/.test(model) ? "none" : "low";
        }
        const call = (body: Record<string, unknown>) =>
          fetch(p.url, {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${p.key}` },
            body: JSON.stringify(body),
            signal: reply ? AbortSignal.any([reply.signal, AbortSignal.timeout(12_000)]) : AbortSignal.timeout(Math.min(15_000, left)),
          });
        let res = await call(payload);
        if (res.status === 400 && "reasoning_effort" in payload) {
          // A provider that doesn't know the reasoning settings: try once without them.
          const body = (await res.clone().text()).slice(0, 300);
          if (/reasoning/i.test(body)) {
            delete payload.reasoning_effort;
            delete payload.include_reasoning;
            res = await call(payload);
          }
        }
        if (!res.ok) {
          const body = (await res.text()).slice(0, 300);
          console.error(`[ai] ${id} HTTP ${res.status}${reply ? "" : `: ${body}`}`);
          reply?.onProblem?.(`The AI service answered HTTP ${res.status}${res.status === 401 || res.status === 403 ? " (the API key was refused)" : res.status === 404 ? " (no such model: check REPLY_AI_MODEL)" : res.status === 429 ? " (limit used up)" : ""}.`);
          if (res.status === 404 || /model_not_found|does not exist|not found/i.test(body)) {
            missing.add(id);
            continue; // try the next model
          }
          // Limit used up (429) or the model is busy/down (5xx, e.g. Gemini's "high demand"):
          // each model has its own capacity, so try the next one.
          if (res.status === 429 || res.status >= 500) {
            restingUntil.set(id, Date.now() + (res.status === 429 ? 10 : 2) * 60_000);
            continue;
          }
          break; // quota / auth / outage: try the next provider
        }
        const data = (await res.json()) as {
          choices?: { message?: { content?: string }; finish_reason?: string }[];
          usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number };
        };
        // One line per call in the Vercel logs, to keep an eye on token use.
        console.log(`[ai] ${id} tokens in=${data.usage?.prompt_tokens ?? "?"} out=${data.usage?.completion_tokens ?? "?"}`);
        const value = accept(parseJson(data.choices?.[0]?.message?.content ?? ""));
        if (value) return { value, provider: p.name };
        console.error(`[ai] ${id} returned unusable output`);
        reply?.onProblem?.(data.choices?.[0]?.finish_reason === "length" ? "The AI ran out of room before finishing the reply." : "The AI's answer could not be used.");
      } catch (e) {
        if (reply) {
          console.error(`[ai] ${id} failed`);
          reply.onProblem?.(e instanceof Error && /no JSON/.test(e.message) ? "The AI sent back an empty or cut-off answer." : e instanceof Error && e.name.includes("Timeout") ? "The AI took too long to answer." : "The AI could not be reached.");
        }
        else console.error(`[ai] ${id} failed:`, e instanceof Error ? e.message : e);
      }
    }
  }
  return null;
}
