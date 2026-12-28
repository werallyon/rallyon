import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createRallyOnAIHandler } from "./handler.ts";

// Thin Deno wiring only. All request logic, CORS, rate limiting, and
// grounded filtering live in handler.ts so they can be unit tested with
// the repo test runner (Deno is not required to run those tests).
const handle = createRallyOnAIHandler({
  getEnv: (name: string) => Deno.env.get(name),
  fetchFn: (input: string, init?: RequestInit) => fetch(input, init),
});

Deno.serve(handle);
