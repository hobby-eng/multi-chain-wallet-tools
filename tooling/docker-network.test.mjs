import { describe, expect, it } from "vitest";
import { assertNoHostNetwork } from "./docker-network.mjs";

describe("the Docker network rule", () => {
  it.each([
    ["a workflow line", "docker build --platform linux/amd64 \\\n  --network host \\\n  ."],
    ["an equals form", "docker build --network=host ."],
    ["an argument list", 'run("docker", [\n    "build",\n    "--network",\n    "host",\n  ]);'],
    ["a Dockerfile step", "RUN --network=host pnpm install"],
    ["the short option", "docker run --net=host image"],
    ["the short option with a space", "docker run --net host image"],
    ["a quoted value", 'docker build --network "host" .'],
    ["a single-quoted argument list", "spawn('docker', ['run', '--net', 'host'])"],
    ["a Compose file", "services:\n  build:\n    network_mode: host\n"],
  ])("refuses host networking in %s", (_kind, text) => {
    expect(() => assertNoHostNetwork([{ path: "build", text }])).toThrow(
      "build builds with host networking",
    );
  });

  it("admits the default network and steps without network", () => {
    expect(() =>
      assertNoHostNetwork([
        { path: "Dockerfile", text: "RUN --network=none pnpm verify\nRUN pnpm install" },
        { path: "ci.yml", text: "docker build --platform linux/amd64 --file Dockerfile ." },
        { path: "hosts.mjs", text: 'const hosts = ["--network-timeout", "host.docker.internal"];' },
      ]),
    ).not.toThrow();
  });
});
