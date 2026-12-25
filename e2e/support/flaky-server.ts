import http from "node:http";
import type { AddressInfo } from "node:net";

/**
 * The app behind a connection that can break. Playwright's offline mode doesn't reliably
 * reach service workers, and here `navigator.onLine` stays true, as on bad reception.
 */
export async function flakyServer(origin: string) {
  /** "slow" accepts requests and never answers. "partial" fails some of the app's files. */
  let mode: "ok" | "down" | "slow" | "partial" = "ok";
  let version: string | null = null;
  const realId = /"id":"([^"]+)"/.exec(await (await fetch(`${origin}/sw.js`)).text())![1];
  const requests: string[] = [];

  const server = http.createServer(async (req, res) => {
    const url = req.url!;
    requests.push(url);
    if (mode === "down") return req.socket.destroy();
    if (mode === "slow") return;
    if (mode === "partial" && url.startsWith("/progress")) return req.socket.destroy();
    try {
      const headers = new Headers();
      for (const [name, value] of Object.entries(req.headers)) {
        if (typeof value === "string" && !/^(host|connection|accept-encoding|if-.*)$/.test(name)) {
          headers.set(name, value);
        }
      }
      const answer = await fetch(origin + (version ? url.replaceAll(version, realId) : url), {
        method: req.method,
        headers,
        redirect: "manual",
      });
      let body = Buffer.from(await answer.arrayBuffer());
      const type = answer.headers.get("content-type") ?? "";
      // A new deployment: the same app under another build id.
      if (version && /html|javascript|x-component/.test(type)) {
        body = Buffer.from(body.toString("utf8").replaceAll(realId, version));
      }
      answer.headers.forEach((value, name) => {
        if (!/^(content-length|content-encoding|transfer-encoding|connection|etag)$/.test(name)) {
          res.setHeader(name, value);
        }
      });
      res.writeHead(answer.status);
      res.end(body);
    } catch {
      req.socket.destroy();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "localhost", resolve));
  return {
    url: `http://localhost:${(server.address() as AddressInfo).port}`,
    requests,
    set: (next: typeof mode) => {
      mode = next;
      if (next !== "ok") server.closeIdleConnections();
    },
    deploy: (id: string) => {
      version = id;
    },
    close: () => {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(resolve));
    },
  };
}
