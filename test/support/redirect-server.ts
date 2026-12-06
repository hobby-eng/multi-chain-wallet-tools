import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

/** A loopback HTTP server whose `/start` redirects to `/target`, counting the requests `/target` got. */
export interface RedirectServer {
  readonly startUrl: string;
  readonly targetRequests: () => number;
  readonly close: () => Promise<void>;
}

/** Starts a RedirectServer on 127.0.0.1 answering `/start` with `status`; close it after the test. */
export async function startRedirectServer(status = 302): Promise<RedirectServer> {
  let targetRequests = 0;
  const server = createServer((request, response) => {
    if (request.url === "/target") {
      targetRequests += 1;
      response.writeHead(200, { "content-type": "application/json" }).end("{}");
    } else response.writeHead(status, { location: "/target" }).end();
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo; // listen() on a TCP port gives an AddressInfo.
  return {
    startUrl: `http://127.0.0.1:${port}/start`,
    targetRequests: () => targetRequests,
    close: () =>
      new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      ),
  };
}
