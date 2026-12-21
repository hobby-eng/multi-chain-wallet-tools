/** A declaration with a doc comment. */
export function documented(): number {
  return 1;
}

export function undocumentedDirect(): number {
  return 2;
}

/** @deprecated */
export function tagsOnly(): number {
  return 3;
}

export const undocumentedMember = 4;

/** A member read through a namespace import. */
export const documentedMember = 5;

export const unreadMember = 6;

export function localOnly(): number {
  return 7;
}

export function testOnly(): number {
  return 8;
}
