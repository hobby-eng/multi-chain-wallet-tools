// UniformDraw: every number below a count stands for the same number of byte patterns, counted
// over every pattern of the bytes a draw reads; dropped values are drawn again, within a bound;
// bytes are read big-endian and wiped. The sources here are deterministic byte queues.
import { describe, expect, it } from "vitest";
import type { RandomBytes } from "../src/random-byte-source.js";
import { UniformDraw } from "../src/uniform-draw.js";

/** A source that hands out `draws` in order, each of the length asked, and counts its calls. */
function queue(draws: readonly (readonly number[])[]): {
  readonly source: RandomBytes;
  readonly given: Uint8Array[];
} {
  const given: Uint8Array[] = [];
  const source: RandomBytes = (length) => {
    const next = draws[given.length] ?? [];
    if (next.length !== length) throw new Error(`Asked ${length} bytes, queued ${next.length}.`);
    const bytes = Uint8Array.from(next);
    given.push(bytes);
    return bytes;
  };
  return { source, given };
}

/** The code of what `run` throws. */
function refusal(run: () => unknown): string | undefined {
  try {
    run();
  } catch (cause) {
    return cause instanceof Error && "code" in cause ? String(cause.code) : String(cause);
  }
  return undefined;
}

/** `value` as `width` bytes, big-endian. */
function bigEndian(value: number, width: number): number[] {
  return Array.from({ length: width }, (_, index) => (value >> (8 * (width - 1 - index))) & 0xff);
}

describe("UniformDraw.below", () => {
  // Counts of one byte and of two, among them the worst case for drops (129 drops 127 of 256).
  it.each([2, 3, 5, 20, 60, 129, 255, 256, 257, 1000, 40_000])(
    "gives every number below %i the same number of byte patterns, and draws the rest again",
    (count) => {
      const width = count <= 256 ? 1 : 2;
      const span = 256 ** width;
      const shares = Array.from({ length: count }, () => 0);
      let dropped = 0;
      for (let pattern = 0; pattern < span; pattern += 1) {
        // A dropped pattern is followed by the pattern of 0, which every count keeps.
        const { source, given } = queue([bigEndian(pattern, width), bigEndian(0, width)]);
        const value = new UniformDraw(source).below(count);
        if (given.length === 1) shares[value] = (shares[value] ?? 0) + 1;
        else {
          expect(value).toBe(0);
          dropped += 1;
        }
      }
      expect(dropped).toBe(span % count);
      expect(new Set(shares)).toEqual(new Set([(span - (span % count)) / count]));
    },
  );

  it("reads the fewest bytes that hold the count, big-endian, and none for one choice", () => {
    expect(new UniformDraw(queue([[]]).source).below(1)).toBe(0);
    expect(new UniformDraw(queue([[0x01, 0x02]]).source).below(1000)).toBe(258);
    expect(new UniformDraw(queue([[0xff, 0xff, 0xff, 0xff]]).source).below(2 ** 32)).toBe(
      2 ** 32 - 1,
    );
    expect(new UniformDraw(queue([[0x01, 0x00, 0x00]]).source).below(2 ** 16 + 1)).toBe(65_536);
  });

  it("wipes every buffer it reads, kept or dropped", () => {
    const { source, given } = queue([[0xff], [0x07]]);
    expect(new UniformDraw(source).below(3)).toBe(1);
    expect(given).toEqual([Uint8Array.of(0), Uint8Array.of(0)]);
  });

  it("refuses a count that is no whole number from 1 to 2^32", () => {
    for (const count of [0, -1, 1.5, Number.NaN, 2 ** 32 + 1, Number.POSITIVE_INFINITY])
      expect(refusal(() => new UniformDraw(queue([]).source).below(count))).toBe(
        "core.uniform-draw.choices",
      );
  });

  it("refuses a source that gives only dropped values, after 64 draws", () => {
    const dropped = Array.from({ length: 70 }, () => [0xff]);
    const { source, given } = queue(dropped);
    // 255 is the one value of a byte that a count of 3 drops.
    expect(refusal(() => new UniformDraw(source).below(3))).toBe("core.uniform-draw.random");
    expect(given).toHaveLength(64);
  });

  it("refuses a source that gives the wrong number of bytes", () => {
    const short: RandomBytes = () => new Uint8Array(1);
    expect(() => new UniformDraw(short).below(1000)).toThrow(
      "Random-byte source returned 1 bytes; expected 2 bytes.",
    );
  });

  it("draws from the browser's cryptographic generator by default", () => {
    const values = Array.from({ length: 200 }, () => new UniformDraw().below(7));
    expect(values.every((value) => Number.isInteger(value) && value >= 0 && value < 7)).toBe(true);
    expect(new Set(values).size).toBe(7);
  });
});

describe("UniformDraw.pick", () => {
  it("gives the entry at the number drawn below the list's length", () => {
    const { source } = queue([[0x05], [0xff], [0x01]]);
    const draw = new UniformDraw(source);
    expect(draw.pick(["a", "b", "c"])).toBe("c");
    // For a list of 3 a byte keeps 0 to 254, 85 values for each entry, and drops 255.
    expect(draw.pick(["a", "b", "c"])).toBe("b");
  });

  it("refuses an empty list as no choice", () => {
    expect(refusal(() => new UniformDraw(queue([]).source).pick([]))).toBe(
      "core.uniform-draw.choices",
    );
  });
});
