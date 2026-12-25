/** Sample gear has "(DEMO)" in its name. A row that already says DEMO leaves it out of the gear. */
export const gearNames = (names: string[], demo: boolean) => (demo ? names.map((n) => n.replace(" (DEMO)", "")) : names);
