/** The right that covers every other. Whoever has it may do everything in the shop. */
export const COVERS_ALL = "owner";

/** Whether these rights allow what `permission` names. */
export function has(rights: readonly string[], permission: string): boolean {
  return rights.includes(permission) || rights.includes(COVERS_ALL);
}

/** Drops the entries whose right is missing. One that needs no right always stays. */
export function filterByPermission<T extends { permission?: string }>(
  items: readonly T[],
  rights: readonly string[],
): T[] {
  return items.filter(
    ({ permission }) => !permission || has(rights, permission),
  );
}

/** What an entry of a menu says of itself here; the entries below it are of its own kind. */
interface MenuEntry<T> {
  permission?: string;
  route?: string;
  children?: T[];
}

/**
 * Drops the entries of a menu whose right is missing, in its groups too. A group
 * of which nothing is left is an entry like any other when it has a page of its
 * own, and goes when it has none.
 */
export function filterMenuItems<T extends MenuEntry<T>>(
  items: readonly T[],
  rights: readonly string[],
): T[] {
  return filterByPermission(items, rights).flatMap((item): T[] => {
    if (!item.children) return [item];
    const children = filterMenuItems(item.children, rights);
    if (children.length > 0) return [{ ...item, children }];
    return item.route === undefined ? [] : [{ ...item, children: undefined }];
  });
}

/** What a band of the settings menu says of itself here. */
interface SettingsBand {
  groups: { items: { permission?: string }[] }[];
}

/**
 * Drops the entries of the settings menu whose right is missing. A group left
 * without entries goes, so that no title stands over nothing, and its band stays.
 */
export function filterSettingsBands<T extends SettingsBand>(
  bands: readonly T[],
  rights: readonly string[],
): T[] {
  return bands.map((band) => ({
    ...band,
    groups: band.groups
      .map((group) => ({
        ...group,
        items: filterByPermission(group.items, rights),
      }))
      .filter((group) => group.items.length > 0),
  }));
}
