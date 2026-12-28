// The network rule of the Docker builds (CORE-55): they keep Docker's default bridge network. Host
// networking would let every networked build step (apt, npm, cargo install with its build scripts,
// pnpm install, cargo fetch) reach the services bound to the host's loopback, use the abstract
// sockets of its network namespace (an X server's, for one) and bind host ports. The bridge still
// lets such a step reach the internet, the local network and the host's other addresses, the
// bridge's gateway among them; no narrower form exists without an egress proxy or a change of the
// Docker daemon (SECURITY.md, build and release integrity). A Dockerfile step that needs no network says
// --network=none.

// `--network` or its short form `--net`, with `=` or white space, the value quoted or not; an
// argument list in either quotes; a Compose file's `network_mode`.
const HOST_NETWORK =
  /--net(?:work)?(?:=|\s+)["']?host\b|["']--net(?:work)?["'],\s*["']host["']|network_mode:\s*["']?host\b/u;

/**
 * Refuses host networking in any of `files` (`{ path, text }`): a workflow or shell line
 * (`--network host`, `--net=host`), an argument list (`"--network", "host"`), a Dockerfile step
 * (`RUN --network=host`) or a Compose file (`network_mode: host`).
 */
export function assertNoHostNetwork(files) {
  for (const { path, text } of files)
    if (HOST_NETWORK.test(text))
      throw new Error(`${path} builds with host networking; keep Docker's default network.`);
}
