/**
 * The lowest Node Renderizr runs on (ADR 27). It imports nothing, not even
 * Node's builtins, so it loads and prints its refusal on any Node.
 */

/** Keep in step with `engines.node` in package.json. */
const [FLOOR_MAJOR, FLOOR_MINOR] = [22, 13];

export function meetsNodeFloor(version) {
    const [major, minor] = version.split(".").map(Number);
    return (
        major > FLOOR_MAJOR || (major === FLOOR_MAJOR && minor >= FLOOR_MINOR)
    );
}

export const nodeRefusal = (version) =>
    `Renderizr needs Node ${FLOOR_MAJOR}.${FLOOR_MINOR} or newer; this is ${version}.\n`;
