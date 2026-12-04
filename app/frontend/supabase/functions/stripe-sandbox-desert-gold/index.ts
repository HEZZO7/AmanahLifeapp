import { createHandler, readConfig } from "./handler.ts";

Deno.serve(createHandler(readConfig((key) => Deno.env.get(key))));
