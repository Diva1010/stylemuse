// Minimal Gemini REST client used straight from the browser (personal app, your own key).
// - Serial queue with a minimum interval to stay under free-tier RPM
// - Retries on 429/5xx with backoff
// - JSON mode

export type Part = { text: string } | { inline_data: { mime_type: string; data: string } };

export class GeminiError extends Error {
  status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.status = status;
  }
}

export interface GeminiConfig {
  apiKey: string;
  model: string;
  requestIntervalMs: number;
}

let chain: Promise<unknown> = Promise.resolve();
let lastCallAt = 0;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Run fn after previous calls finish and at least `intervalMs` after the last call started. */
function enqueue<T>(intervalMs: number, fn: () => Promise<T>): Promise<T> {
  const run = chain.then(async () => {
    const wait = lastCallAt + intervalMs - Date.now();
    if (wait > 0) await sleep(wait);
    lastCallAt = Date.now();
    return fn();
  });
  chain = run.catch(() => undefined);
  return run;
}

export async function generateJson(
  cfg: GeminiConfig,
  parts: Part[],
  opts: {
    temperature?: number;
    maxRetries?: number;
    fetchImpl?: typeof fetch;
    /** Gemini tools such as [{ url_context: {} }]. JSON mode can't be combined with tools, so the reply is parsed leniently instead. */
    tools?: unknown[];
    /** Receives the candidate's url_context metadata (what the model could and couldn't fetch). */
    onUrlMeta?: (meta: unknown) => void;
    /** Return the reply text as is instead of parsing JSON (needed for tool/search replies). */
    raw?: boolean;
    /** Receives the whole response body (e.g. to read grounding metadata). */
    onResponse?: (json: unknown) => void;
  } = {},
): Promise<unknown> {
  if (!cfg.apiKey) throw new GeminiError("No Gemini API key set. Add it in Settings.");
  const f = opts.fetchImpl ?? fetch;
  const maxRetries = opts.maxRetries ?? 3;
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cfg.model)}:generateContent`;

  return enqueue(cfg.requestIntervalMs, async () => {
    let attempt = 0;
    for (;;) {
      let res: Response;
      try {
        res = await f(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": cfg.apiKey },
          body: JSON.stringify({
            contents: [{ role: "user", parts }],
            ...(opts.tools ? { tools: opts.tools } : {}),
            generationConfig: {
              ...(opts.tools ? {} : { responseMimeType: "application/json" }),
              temperature: opts.temperature ?? 0.7,
            },
          }),
        });
      } catch (e) {
        throw new GeminiError(`Network error calling Gemini: ${(e as Error).message}`);
      }
      if (res.ok) {
        const json = await res.json();
        opts.onResponse?.(json);
        opts.onUrlMeta?.(json?.candidates?.[0]?.urlContextMetadata ?? json?.candidates?.[0]?.url_context_metadata);
        const text: string | undefined = json?.candidates?.[0]?.content?.parts
          ?.map((p: { text?: string }) => p.text ?? "")
          .join("");
        if (!text) {
          const reason = json?.promptFeedback?.blockReason ?? json?.candidates?.[0]?.finishReason ?? "empty response";
          throw new GeminiError(`Gemini returned no content (${reason}).`);
        }
        return opts.raw ? text : parseJsonLoose(text);
      }
      const retryable = res.status === 429 || res.status >= 500;
      if (retryable && attempt < maxRetries) {
        attempt++;
        await sleep(Math.min(30000, 2000 * 2 ** attempt));
        continue;
      }
      let detail = "";
      try {
        detail = (await res.json())?.error?.message ?? "";
      } catch {
        /* ignore */
      }
      if (res.status === 429) {
        throw new GeminiError(
          `Gemini rate/daily quota hit (429). Free-tier daily limits are low; try later or use a paid key. ${detail}`,
          429,
        );
      }
      if (res.status === 404) {
        throw new GeminiError(`Model "${cfg.model}" not found. Check the model name in Settings. ${detail}`, 404);
      }
      throw new GeminiError(`Gemini error ${res.status}. ${detail}`, res.status);
    }
  });
}

/** Parses JSON even if the model wrapped it in a markdown fence. */
export function parseJsonLoose(text: string): unknown {
  const t = text.trim();
  try {
    return JSON.parse(t);
  } catch {
    const m = t.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (m) return JSON.parse(m[1]);
    const start = t.search(/[[{]/);
    if (start >= 0) {
      const end = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
      if (end > start) return JSON.parse(t.slice(start, end + 1));
    }
    throw new GeminiError("Model did not return valid JSON.");
  }
}
