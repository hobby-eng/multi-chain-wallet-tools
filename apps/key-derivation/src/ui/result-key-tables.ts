import { fieldColumns, type ResultField, type ResultFieldGroup } from "@ckd/core/types.js";

/** One group's line of a key table: its field under each of the table's columns, or none. */
export interface KeyTableRow {
  readonly group: ResultFieldGroup;
  readonly cells: readonly (ResultField | undefined)[];
}

/** One table of a row's key groups: the field that heads each column, and the groups' lines. */
export interface KeyTable {
  readonly columns: readonly ResultField[];
  readonly rows: readonly KeyTableRow[];
}

/** Each field of a list with its column: its disclosure class, its label and which repeat it is. */
function withColumns(fields: readonly ResultField[]): [string, ResultField][] {
  const repeats = new Map<string, number>();
  return fields.map((field) => {
    const column = `${field.secret ? "secret" : "public"}\n${field.label}`;
    const repeat = repeats.get(column) ?? 0;
    repeats.set(column, repeat + 1);
    return [`${column}\n${repeat}`, field];
  });
}

/** The table of `groups`: every column any of them has, in their order, and each group's cells. */
function keyTable(groups: readonly ResultFieldGroup[]): KeyTable {
  const lines = groups.map((group) => ({ group, fields: new Map(withColumns(group.basic)) }));
  const columns = fieldColumns(
    lines.map(({ fields }) => [...fields]),
    ([column]) => column,
  );
  return {
    columns: columns.map(([, field]) => field),
    rows: lines.map(({ group, fields }) => ({
      group,
      cells: columns.map(([column]) => fields.get(column)),
    })),
  };
}

/**
 * The tables in which Simple mode shows a row's key groups: a masternode's owner, voting, operator
 * and Platform node keys, an identity's key slots, a multisig wallet's cosigners. A column stands
 * for one label and one disclosure class, so every value sits under the heading of its own field
 * and a secret never stands under a public key's heading (AUD-040-UI001). Consecutive groups that
 * share a column share a table, and a group that lacks one of its table's fields leaves that cell
 * empty, as a cosigner given by its xpub has no private key; a group with no column in common with
 * the one before starts a new table, so unrelated keys do not widen one table with empty cells.
 */
export class ResultKeyTables {
  /** The tables of `groups`, in their order; a group without fields joins the table before it. */
  static of(groups: readonly ResultFieldGroup[]): KeyTable[] {
    const runs: { groups: ResultFieldGroup[]; columns: Set<string> }[] = [];
    for (const group of groups) {
      const columns = withColumns(group.basic).map(([column]) => column);
      const last = runs.at(-1);
      const joins = columns.length === 0 || columns.some((column) => last?.columns.has(column));
      if (last !== undefined && joins) {
        last.groups.push(group);
        for (const column of columns) last.columns.add(column);
      } else runs.push({ groups: [group], columns: new Set(columns) });
    }
    return runs.map((run) => keyTable(run.groups));
  }
}
