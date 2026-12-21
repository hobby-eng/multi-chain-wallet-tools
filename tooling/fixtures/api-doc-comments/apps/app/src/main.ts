import { documented, tagsOnly, undocumentedDirect } from "../../../packages/alpha/src/api.js";
import * as api from "@fixture/alpha/api.js";
import pick from "../../../packages/alpha/src/default.js";
import { documentedReexported, undocumentedReexported } from "@fixture/alpha/index.js";
import type { UndocumentedType } from "../../../packages/alpha/src/types.js";

type Reader = typeof import("../../../packages/alpha/src/types.js").undocumentedTypeOf;

export async function run(value: UndocumentedType, read: Reader): Promise<number> {
  const { undocumentedDynamic } = await import("../../../packages/alpha/src/dynamic.js");
  return (
    documented() +
    tagsOnly() +
    undocumentedDirect() +
    api.undocumentedMember +
    api.documentedMember +
    pick() +
    documentedReexported() +
    undocumentedReexported() +
    value.value +
    read() +
    undocumentedDynamic()
  );
}
