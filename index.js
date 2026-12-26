/**
 * Host half of the file system explorer bundle.
 *
 * The plugin's interface lives in the Client half (./client.js): the explorer
 * occupant that replaces the Workspaces section in the left sidebar. Folder
 * levels are read from the Host through the existing directory-browsing Remote
 * exposed by the workspace UI service, and sessions open through the same
 * service, so this half registers nothing of its own and keeps no state.
 */
export function apply() {}
