import type { Server } from "node:http";

/**
 * Graceful shutdown: stop accepting new connections, give in-flight
 * requests `timeoutMs` to finish, then force-close remaining sockets,
 * disconnect downstream resources, and exit. Idempotent — repeated
 * signals (SIGINT then SIGTERM) run the sequence once.
 */
export interface ShutdownOptions {
  timeoutMs?: number;
  disconnect: () => Promise<void>;
  exit?: (code: number) => void;
  log?: (message: string) => void;
}

export function createGracefulShutdown(
  server: Server,
  options: ShutdownOptions,
): (signal: string) => Promise<void> {
  const exit = options.exit ?? ((code: number) => process.exit(code));
  const log = options.log ?? ((m: string) => process.stdout.write(`${m}\n`));
  let started = false;

  return async (signal: string): Promise<void> => {
    if (started) return;
    started = true;
    log(`Received ${signal}; shutting down`);

    const drained = new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
    const forceTimer = new Promise<void>((resolve) => {
      setTimeout(() => {
        log("Graceful drain timed out; force-closing connections");
        server.closeAllConnections?.();
        resolve();
      }, options.timeoutMs ?? 10_000);
    });

    await Promise.race([drained, forceTimer]);
    try {
      await options.disconnect();
    } catch (error) {
      console.error("Failed to disconnect during shutdown", error);
    }
    exit(0);
  };
}
