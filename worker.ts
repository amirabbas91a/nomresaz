import { runWithRequestDb } from "./src/db";
// @ts-expect-error generated at build time by @opennextjs/cloudflare
import openNextHandler from "./.open-next/worker.js";
// @ts-expect-error generated at build time by @opennextjs/cloudflare
export { DOQueueHandler, DOShardedTagCache, BucketCachePurge } from "./.open-next/worker.js";

type Env = {
  DATABASE_URL?: string;
  [key: string]: unknown;
};

type ExecutionContext = {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
};

const worker = {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    let closeFn: (() => Promise<void>) | undefined;
    try {
      const { result: res, close } = await runWithRequestDb<Response>(env.DATABASE_URL, () =>
        openNextHandler.fetch(request, env, ctx) as Promise<Response>,
      );
      closeFn = close;

      if (res instanceof Response && res.body) {
        const { readable, writable } = new TransformStream();
        ctx.waitUntil(
          res.body
            .pipeTo(writable)
            .catch(() => {})
            .finally(() => close()),
        );
        return new Response(readable, {
          status: res.status,
          statusText: res.statusText,
          headers: res.headers,
        });
      }

      ctx.waitUntil(close());
      return res;
    } catch (err) {
      if (closeFn) ctx.waitUntil(closeFn());
      throw err;
    }
  },
};

export default worker;
