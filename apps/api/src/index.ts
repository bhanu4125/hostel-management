import { createApp } from "./app.js";
import { env } from "./config/env.js";

const app = createApp();
app.listen(env.API_PORT, () => {
  process.stdout.write(`API listening on http://localhost:${env.API_PORT} (${env.NODE_ENV})\n`);
});
