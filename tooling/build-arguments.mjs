// The command lines of the HTML builders, admitted whole before any option is read.

/** The options every tool builder takes, each with a value. */
export const TOOL_BUILD_OPTIONS = Object.freeze([
  "--profile",
  "--coins",
  "--exclude-coins",
  "--features",
  "--exclude",
  "--output",
]);

/**
 * Admits `args` whole: every argument is a known option, `--name value` or `--name=value` for one
 * of `values` and a bare `--name` for one of `flags`, and none appears twice. Before this a typo
 * such as `--coin bitcoin` was ignored, and the builder made the full artifact instead of the
 * pruned one asked for; a planner given an unknown option printed its usual plan (AUD-035-BLD003).
 */
export function admitBuildArguments(args, { values = [], flags = [] } = {}) {
  const known = [...values, ...flags];
  const seen = new Set();
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    // `pnpm <script> -- <options>` hands its `--` on to the script it runs, after the script's own
    // arguments: one is passed over wherever it stands.
    if (argument === "--" && !seen.has("--")) {
      seen.add("--");
      continue;
    }
    const equals = argument.indexOf("=");
    const name = argument.startsWith("--") && equals > 0 ? argument.slice(0, equals) : argument;
    if (!known.includes(name))
      throw new Error(
        `Unknown build argument ${JSON.stringify(argument)}. Known options: ${known.join(", ")}.`,
      );
    if (seen.has(name)) throw new Error(`${name} is given more than once.`);
    seen.add(name);
    if (flags.includes(name)) {
      if (name !== argument) throw new Error(`${name} takes no value.`);
      continue;
    }
    const value = name === argument ? args[++index] : argument.slice(equals + 1);
    if (value === undefined || value.trim() === "" || value.startsWith("--"))
      throw new Error(`${name} requires a value.`);
  }
}

/**
 * The value of the option `name` in `args`, as `--name value` or `--name=value`, or undefined:
 * every command reads its values here, so that both forms that admitBuildArguments takes are read
 * (AUD-036-BLD002).
 */
export function optionValue(args, name) {
  for (let index = 0; index < args.length; index += 1) {
    if (args[index] === name) return args[index + 1];
    if (args[index].startsWith(`${name}=`)) return args[index].slice(name.length + 1);
  }
  return undefined;
}

/** What only the build matrix reads, and what only a build of the canonical or one page reads. */
const MATRIX_ONLY = Object.freeze(["--smoke", "--check", "--plan"]);
const SINGLE_BUILD_ONLY = Object.freeze([
  "--coins",
  "--exclude-coins",
  "--features",
  "--exclude",
  "--output",
]);

/**
 * Refuses an option of the profile builder that its mode would pass over: without --matrix,
 * --plan, --check and --smoke, which would otherwise start the canonical build of both editions;
 * with it, the options of one build, which the matrix's own plan would otherwise replace
 * (AUD-035-BLD003).
 */
export function admitBuildModes(args) {
  const given = (option) =>
    args.some((argument) => argument === option || argument.startsWith(`${option}=`));
  if (given("--matrix")) {
    const misplaced = SINGLE_BUILD_ONLY.filter(given);
    if (misplaced.length > 0)
      throw new Error(
        `--matrix builds every variant of its plan and takes no ${misplaced.join(", ")}; build one page without --matrix.`,
      );
    return;
  }
  const misplaced = MATRIX_ONLY.filter(given);
  if (misplaced.length > 0)
    throw new Error(
      `${misplaced.join(", ")} ${misplaced.length === 1 ? "works" : "work"} only with --matrix; without it this script builds the canonical pages.`,
    );
}
