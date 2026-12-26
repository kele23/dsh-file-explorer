# File system explorer

Replaces the **Workspaces** section in the left sidebar with a VS Code-like folder explorer. Selecting a folder expands or collapses it; expanding shows its subfolders, the sessions started in that folder, and a separate collapsible group for its archived sessions. Registered Workspaces are marked directly on their folder rows and can start a new session, while other folders can be registered as Workspaces.

Repository: <https://github.com/kele23/dsh-file-explorer>

## Behavior

- The explorer starts at your home folder (or at the configured starting folder) and expands it. **Parent folder** moves one level up (up to the filesystem root); **Home** (or **Start folder** when a starting folder is configured) returns to the configured start.
- Every folder level is read again when it is opened, so the tree reflects the current file system instead of a saved copy.
- Each child level indents at least 12px beyond its parent row, with the root row keeping a base indent. Session rows reserve the folder chevron slot so their icon and name align with the child folders of the same parent.
- **Refresh** reloads every open folder and the root. Only folders are listed; files are not shown.
- Sessions are grouped under the folder they were started in (their working directory). Active sessions appear directly under the folder, newest first by last use; archived sessions sit in a separate collapsible **Archived (N)** group. Subagent/side-session rows, blank placeholder sessions, and sessions without a folder are not listed.
- Each session shows its state on the right: a running session shows a labeled dot and **Running**; other sessions show their relative last-use age (**5m ago**, **2h ago**, **3d ago**). Sessions unused for more than a day are dimmed. Every folder that contains a running session in its subtree, including collapsed ancestor folders, shows the same running dot as the chat rows.
- A folder shows the first five active sessions and a **Show more** button for the rest, in pages of five. Active sessions can be pinned: pinned sessions stay above the other active sessions, separated from the unpinned rows by a thin line. The pin button appears on hover or keyboard focus, and pinned sessions stay pinned across reloads.
- Selecting an active session opens it in the main area and highlights the viewed session. Archived rows stay non-openable and explain that they must be unarchived first.
- Active session rows offer an **Archive session** action on hover or keyboard focus. Archiving moves the session into its folder's Archived group; if the Host refuses because the session still has running work, a dismissible notice shows the reason.
- A folder that is a registered DSH Workspace carries a workspace badge and a **New session** button that opens a new session in that Workspace. Other folders carry an **Add workspace** button that registers the folder through the Workspace controller; once registered, DSH's own New Session workspace picker also offers that folder. A failed registration shows a dismissible error notice with the Host's message.
- A project folder (one whose listing contains `.git`) hides its subfolders by default when expanded. Its sessions remain visible and an **Expand project (N)** control reveals the subfolders; collapsing the folder resets this behavior.
- **Explorer settings** (the settings button in the section header) configures whether hidden folders are shown and the starting folder (an absolute path; empty means the Host home folder). The hidden-folder switch applies immediately; the starting folder applies when it changes, without collapsing the open tree. The settings are written to the DSH profile configuration and survive a server restart; the pinned session ids are kept in this browser's local storage.
- Keyboard: Arrow Up/Down move between rows, Arrow Right expands or enters a folder or archived group, Arrow Left collapses or returns to the parent, Enter/Space toggles a folder or archived group or opens a session; the folder actions, pin, Expand project, and Show more buttons are reachable with Tab.
- Folder listings and session grouping live only in the Web client state: no folder or session data is stored, and closing the page or unloading the plugin discards what it read. The explorer settings live in the DSH profile configuration; only the pinned session ids are saved in browser local storage.

## Requirements and limitations

- Folder levels are read through DSH's built-in directory-browsing capability (the same one used by the workspace directory picker). A Host whose picker only offers the native OS chooser cannot list folders, so the explorer reports that the folder list is unavailable.
- A folder the Host cannot read shows its own error line with **Retry**; a folder with more children than the Host listing returns shows a truncation note. A folder whose only children are hidden says that hidden folders are not shown instead of looking empty.
- The starting-folder setting accepts an absolute path; a missing or unreadable path shows the initial error state until it is corrected in Explorer settings.
- Explorer settings require the DSH settings service. When it is unavailable the settings controls stay disabled, and a write refused by a higher configuration layer is reported in the explorer notice bar.
- Replacing the built-in Workspaces section means its session search, session rename, and workspace edit/remove actions are not part of this section; disabling this bundle restores the built-in section.
- Unloading the plugin removes the explorer and restores the built-in Workspaces section.

## Install

In DeepSeek Harness open **Plugins** > **Add plugin**, select the package directory (this repository root, or the installed bundle directory), then enable the **File system explorer** bundle. The explorer replaces the Workspaces section immediately after installation; no restart is needed for the Web client.

## Tests

The repository includes jsdom interaction tests and package integrity checks. With Node 24:

```sh
npm install
npm test
```

## License

MIT. See [LICENSE](LICENSE).

Written by an AI agent on behalf of @kele23
