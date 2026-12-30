import { handle } from "./app";
import type { Env } from "./types";

export default {
  fetch: (req, env) => handle(req, env),
} satisfies ExportedHandler<Env>;
