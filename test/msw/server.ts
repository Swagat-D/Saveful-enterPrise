import { setupServer } from "msw/node";

/** API base used by every test (vitest.config.ts `test.env`). */
export const API = "https://svforb.test/api/v1";

/** Shared MSW server; tests add their own handlers with `server.use(...)`. */
export const server = setupServer();
