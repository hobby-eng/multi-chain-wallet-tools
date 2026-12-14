// The group settings of a Shamir split, as SSKR and Seed Envelope ask them: how many shares each
// group has and needs, with Add group and Remove. Clear brings back the groups the page starts with.
import { SskrGroupPolicy } from "@ckd/recovery-backup/sskr-groups.js";
import { WipeRegistry } from "@ckd/ui/wipe-registry.js";
import { integer, required } from "./recovery-workspace-shared.js";

interface ThresholdGroupSpec {
  readonly threshold: number;
  readonly count: number;
}

interface ThresholdGroupEditor {
  read(): ThresholdGroupSpec[];
}

const SSKR_GROUP_PARAMETERS = SskrGroupPolicy.parameters();
/** Values of a newly added group: a common 2-of-3 split. */
const NEW_GROUP_SPEC: ThresholdGroupSpec = { threshold: 2, count: 3 };

function groupNumberInput(
  value: number,
  dataName: "groupThreshold" | "groupCount",
): HTMLInputElement {
  const input = document.createElement("input");
  input.type = "number";
  input.min = String(SSKR_GROUP_PARAMETERS.minimum);
  input.max = String(SSKR_GROUP_PARAMETERS.maximumMembers);
  // Also the markup's default, to which Clear puts it back (field-defaults.ts).
  input.value = input.defaultValue = String(value);
  input.dataset[dataName] = "";
  return input;
}

type ThresholdGroupOptions = Readonly<{
  initial: readonly ThresholdGroupSpec[];
  minimumRows: 0 | 1;
  /**
   * "table" (SSKR): "Groups required" and one aligned table of groups under the section heading.
   * "inline" (Gordian Envelope): each group is a row of two labelled fields, compact enough for one
   * cell of the form grid next to the other Envelope fields.
   */
  layout: "table" | "inline";
}>;

export function installThresholdGroupEditor(
  selector: string,
  options: ThresholdGroupOptions,
): ThresholdGroupEditor {
  const container = required<HTMLElement>(selector);
  // Add group and Remove change what Create reads as a field edit does, so they tell the section
  // as a select does: what Create made with the groups before is then retired (R64 L-2).
  const changed = (): void => {
    container.dispatchEvent(new Event("change", { bubbles: true }));
  };
  const { rows, restart } =
    options.layout === "inline"
      ? installInlineGroupRows(container, options, changed)
      : installGroupTable(container, options, changed);
  // Clear brings back the groups the page starts with.
  WipeRegistry.of(document).register(container, restart);
  return {
    read: () =>
      [...rows.querySelectorAll<HTMLElement>("[data-threshold-group-row]")].map((row, index) => ({
        threshold: integer(
          requiredWithin<HTMLInputElement>(row, "[data-group-threshold]"),
          `Group ${index + 1} shares required`,
          1,
          SSKR_GROUP_PARAMETERS.maximumMembers,
        ),
        count: integer(
          requiredWithin<HTMLInputElement>(row, "[data-group-count]"),
          `Group ${index + 1} shares created`,
          1,
          SSKR_GROUP_PARAMETERS.maximumMembers,
        ),
      })),
  };
}

/** The element that holds an editor's group rows, and the way back to its first rows. */
interface GroupRows {
  readonly rows: HTMLElement;
  readonly restart: () => void;
}

/**
 * Renders the group settings as one aligned table: the "Groups required" field written in the editor's
 * HTML comes first, then a header row names the columns once, and each group row holds "Group N", its two
 * numbers and a Remove button. The page writes the help next to the section heading (the
 * `.threshold-settings-heading` around the editor), and "Add group" follows the table.
 */
function installGroupTable(
  container: HTMLElement,
  options: ThresholdGroupOptions,
  changed: () => void,
): GroupRows {
  const groupsRequired = container.querySelector<HTMLElement>(".threshold-groups-required");
  const table = document.createElement("div");
  table.className = "threshold-group-table";
  const header = document.createElement("div");
  header.className = "threshold-group-header";
  // Every input carries its own aria-label, so the visual column header is hidden from screen readers.
  header.setAttribute("aria-hidden", "true");
  for (const text of ["Group", "Shares required", "Shares created", ""]) {
    const cell = document.createElement("span");
    cell.textContent = text;
    header.append(cell);
  }
  const rows = document.createElement("div");
  rows.className = "threshold-group-rows";
  if (groupsRequired !== null) table.append(groupsRequired);
  table.append(header, rows);

  const add = document.createElement("button");
  add.type = "button";
  add.className = "secondary compact threshold-group-add";
  add.textContent = "Add group";

  const synchronizeRows = (): void => {
    const groupRows = [...rows.querySelectorAll<HTMLElement>("[data-threshold-group-row]")];
    header.hidden = groupRows.length === 0;
    add.disabled = groupRows.length >= SSKR_GROUP_PARAMETERS.maximumGroups;
    groupRows.forEach((row, index) => {
      const ordinal = index + 1;
      requiredWithin<HTMLElement>(row, "[data-group-name]").textContent = `Group ${ordinal}`;
      requiredWithin<HTMLInputElement>(row, "[data-group-threshold]").setAttribute(
        "aria-label",
        `Group ${ordinal} shares required`,
      );
      requiredWithin<HTMLInputElement>(row, "[data-group-count]").setAttribute(
        "aria-label",
        `Group ${ordinal} shares created`,
      );
      const remove = requiredWithin<HTMLButtonElement>(row, "[data-remove-threshold-group]");
      remove.setAttribute("aria-label", `Remove group ${ordinal}`);
      remove.disabled = groupRows.length <= options.minimumRows;
    });
  };
  const appendRow = (spec: ThresholdGroupSpec): void => {
    const row = document.createElement("div");
    row.className = "threshold-group-row";
    row.dataset.thresholdGroupRow = "";
    const name = document.createElement("span");
    name.className = "threshold-group-name";
    name.dataset.groupName = "";
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "secondary compact";
    remove.dataset.removeThresholdGroup = "";
    remove.textContent = "Remove";
    remove.addEventListener("click", () => {
      row.remove();
      synchronizeRows();
      changed();
    });
    row.append(
      name,
      groupNumberInput(spec.threshold, "groupThreshold"),
      groupNumberInput(spec.count, "groupCount"),
      remove,
    );
    rows.append(row);
    synchronizeRows();
  };

  add.addEventListener("click", () => {
    appendRow(NEW_GROUP_SPEC);
    changed();
  });
  container.replaceChildren(table, add);
  const restart = (): void => {
    rows.replaceChildren();
    for (const spec of options.initial) appendRow(spec);
    synchronizeRows();
  };
  restart();
  return { rows, restart };
}

/** A number field with its label around it, as the inline layout shows it. */
function labelledGroupInput(
  text: string,
  value: number,
  dataName: "groupThreshold" | "groupCount",
  ariaLabel: string,
): HTMLLabelElement {
  const label = document.createElement("label");
  label.textContent = text;
  const input = groupNumberInput(value, dataName);
  input.setAttribute("aria-label", ariaLabel);
  label.append(input);
  return label;
}

/**
 * Builds the inline layout in `container`: one row per group with its two labelled fields and Remove,
 * then "Add group" with the help next to it.
 */
function installInlineGroupRows(
  container: HTMLElement,
  options: ThresholdGroupOptions,
  changed: () => void,
): GroupRows {
  const rows = document.createElement("div");
  rows.className = "threshold-inline-rows";
  const add = document.createElement("button");
  add.type = "button";
  add.className = "secondary compact";
  add.textContent = "Add group";

  const synchronizeRemoveButtons = (): void => {
    const buttons = [...rows.querySelectorAll<HTMLButtonElement>("[data-remove-threshold-group]")];
    for (const button of buttons) button.disabled = buttons.length <= options.minimumRows;
    add.disabled = buttons.length >= SSKR_GROUP_PARAMETERS.maximumGroups;
  };
  const appendRow = (spec: ThresholdGroupSpec): void => {
    const row = document.createElement("div");
    row.className = "threshold-inline-row";
    row.dataset.thresholdGroupRow = "";
    const ordinal = rows.childElementCount + 1;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "secondary compact";
    remove.dataset.removeThresholdGroup = "";
    remove.textContent = "Remove";
    remove.setAttribute("aria-label", `Remove group ${ordinal}`);
    remove.addEventListener("click", () => {
      row.remove();
      synchronizeRemoveButtons();
      changed();
    });
    row.append(
      labelledGroupInput(
        "Shares required",
        spec.threshold,
        "groupThreshold",
        `Group ${ordinal} shares required`,
      ),
      labelledGroupInput(
        "Shares created",
        spec.count,
        "groupCount",
        `Group ${ordinal} shares created`,
      ),
      remove,
    );
    rows.append(row);
    synchronizeRemoveButtons();
  };

  const addRow = document.createElement("div");
  addRow.className = "threshold-inline-add-row";
  // The group help is written in the page beside the editor (index.html; help-links.test.mjs
  // renders it there); in this layout it follows Add group. A synthetic test page has none.
  const help = container.parentElement?.querySelector<HTMLDetailsElement>(
    ":scope > .threshold-group-help",
  );
  addRow.append(add, ...(help ? [help] : []));
  add.addEventListener("click", () => {
    appendRow(NEW_GROUP_SPEC);
    changed();
  });
  container.replaceChildren(rows, addRow);
  const restart = (): void => {
    rows.replaceChildren();
    for (const spec of options.initial) appendRow(spec);
    synchronizeRemoveButtons();
  };
  restart();
  return { rows, restart };
}

function requiredWithin<T extends Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector<T>(selector);
  if (element === null) throw new Error(`Recovery workspace is missing ${selector}.`);
  return element;
}
