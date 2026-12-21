export function undocumentedReexported(): number {
  return 10;
}

/** A declaration that another module of its package re-exports. */
export function documentedReexported(): number {
  return 11;
}
