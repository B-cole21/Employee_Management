/**
 * If a nav group has only one visible child after role filtering,
 * show that child as a top-level item instead of a collapsible group.
 */
export function promoteSingleChildGroups(items) {
  return items.flatMap((item) => {
    if (!item.children?.length) return [item];
    if (item.children.length === 1) {
      const child = item.children[0];
      return [
        {
          id: child.id,
          label: child.label,
          icon: child.icon,
          roles: child.roles,
          navigateTo: child.navigateTo,
          activeViews: child.activeViews,
        },
      ];
    }
    return [item];
  });
}

/** Open groups that contain the active view (for sidebar expand state). */
export function getGroupsToExpand(menuItems, currentView, { extraViewsByGroupId } = {}) {
  const toOpen = {};
  menuItems.forEach((item) => {
    if (!item.children?.length) return;
    const childIds = item.children.map((c) => c.id);
    const extras = extraViewsByGroupId?.[item.id] || [];
    if (childIds.includes(currentView) || extras.includes(currentView)) {
      toOpen[item.id] = true;
    }
  });
  return toOpen;
}
