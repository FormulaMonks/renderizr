/** What the fixture writers and their tests share about a workspace's JSON. */

import { writeFileSync } from "node:fs";

export const peopleAndSoftwareSystems = (workspace) => [
    ...(workspace.model.people ?? []),
    ...(workspace.model.softwareSystems ?? []),
];

/** Indented by four spaces with a trailing newline, as Biome formats JSON here. */
export function writeFixture(path, workspace) {
    writeFileSync(path, `${JSON.stringify(workspace, null, 4)}\n`);
}
