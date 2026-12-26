/*
 * Client half of the file system explorer bundle.
 *
 * Replaces the Workspaces section in the left sidebar with a folder explorer:
 * folder levels come from the Client `uiWorkspace.listDirectory` capability,
 * sessions started in a folder appear under that folder, and selecting one
 * opens it through `uiWorkspace.openSession`. Expansion, listings, and the
 * session grouping live only in React state; only the explorer settings and
 * the pinned session ids are persisted in browser local storage.
 */

window.__ModuleLoader__.load({
  id: '@dsh-local/view-9d44fb4d-1d4a-493c-808e-1573ee5ad9c3',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    const { useCallback, useEffect, useMemo, useRef, useState } = React;

    /** Locale namespace owned by this plugin. */
    const NS = 'fileSystemTree';
    /** Key of the explorer root row inside the tree. */
    const ROOT_KEY = 'dsh-fs-root';
    /** Prefix for Session rows in keyboard navigation keys. */
    const SESSION_KEY_PREFIX = 'dsh-fs-session:';
    /** Prefix for each folder's archived-session group row. */
    const ARCHIVED_KEY_PREFIX = 'dsh-fs-archived:';
    /** Prefix for each project folder's expand-subfolders row. */
    const PROJECT_KEY_PREFIX = 'dsh-fs-project:';
    /** Profile entry id that owns the persisted explorer settings. */
    const SETTINGS_NAMESPACE = '@dsh-local/view-9d44fb4d-1d4a-493c-808e-1573ee5ad9c3:file-system-tree';
    /** Browser-local key for the pinned session ids. */
    const PINNED_KEY = 'dsh.fileSystemExplorer.pinned.v1';
    /** Sessions shown per folder before the load-more button appears. */
    const SESSION_PAGE_SIZE = 5;
    const DEFAULT_SETTINGS = { showHidden: false, rootPath: '' };
    const EMPTY_SESSIONS = { ids: [], byId: {} };
    const EMPTY_WORKSPACES = { items: [], archivedSessionIds: [] };
    const EMPTY_SESSION_GROUP = { active: [], archived: [] };

    /*
     * Visible copy. The dictionaries cover the baseline locales and the
     * user's language; every other language falls back to English through the
     * locale service's fallback chain.
     */
    const en = {
      explorer: 'Explorer',
      treeLabel: 'Folders and sessions',
      refresh: 'Refresh',
      home: 'Home',
      parent: 'Parent folder',
      loading: 'Loading folders…',
      startupLoading: 'Reading folders…',
      loadFailed: 'Could not read this folder.',
      retry: 'Retry',
      empty: 'No folders here.',
      truncated: "Only part of this folder's subfolders is shown.",
      pageErrorTitle: 'Could not read the file system',
      pageErrorBody: 'The computer did not return its folder list. Check that the folder is accessible and try again.',
      untitled: 'Untitled session',
      settings: 'Explorer settings',
      showHidden: 'Show hidden folders',
      root: 'Starting folder',
      rootHint: 'Absolute path, for example /home/you/projects. Leave empty to start from your Home folder.',
      apply: 'Apply',
      archived: 'Archived',
      startFolder: 'Start folder',
      archivedHint: 'Archived — unarchive it to open',
      running: 'Running',
      emptyHidden: 'Hidden folders are not shown.',
      runningInFolder: 'Contains running sessions',
      sessionTimeNow: 'now',
      sessionTimeMinutes: '{n}m ago',
      sessionTimeHours: '{n}h ago',
      sessionTimeDays: '{n}d ago',
      sessionTimeWeeks: '{n}w ago',
      sessionTimeMonths: '{n}mo ago',
      sessionTimeYears: '{n}y ago',
      lastUsed: 'Last used {when}',
      pinSession: 'Pin session',
      unpinSession: 'Unpin session',
      showMore: 'Show more',
      showMoreLabel: 'Show {n} more sessions',
      workspace: 'Workspace',
      newSession: 'New session',
      newSessionIn: 'New session in {name}',
      addWorkspace: 'Add workspace',
      addWorkspaceFor: 'Add {name} as a workspace',
      workspaceCreateFailed: 'Could not add {name} as a workspace.',
      dismiss: 'Dismiss',
      expandProject: 'Expand project ({n})',
      archiveSession: 'Archive session',
      archiveFailed: 'Could not archive {name}.',
      settingsSaveFailed: 'Could not save the explorer settings.',
    };

    const it = {
      explorer: 'Esplora',
      treeLabel: 'Cartelle e sessioni',
      refresh: 'Aggiorna',
      home: 'Home',
      parent: 'Cartella superiore',
      loading: 'Caricamento cartelle…',
      startupLoading: 'Lettura delle cartelle…',
      loadFailed: 'Impossibile leggere questa cartella.',
      retry: 'Riprova',
      empty: 'Nessuna cartella.',
      truncated: 'Si vede solo una parte delle sottocartelle di questa cartella.',
      pageErrorTitle: 'Impossibile leggere il file system',
      pageErrorBody: "Non è stato possibile leggere l'elenco delle cartelle. Verifica che la cartella sia accessibile e riprova.",
      untitled: 'Sessione senza titolo',
      settings: 'Impostazioni explorer',
      showHidden: 'Mostra cartelle nascoste',
      root: 'Cartella iniziale',
      rootHint: 'Percorso assoluto, per esempio /home/tu/progetti. Lascia vuoto per partire dalla cartella Home.',
      apply: 'Applica',
      archived: 'Archiviate',
      startFolder: 'Cartella iniziale',
      archivedHint: 'Archiviata — ripristinala per aprirla',
      running: 'In esecuzione',
      emptyHidden: 'Le cartelle nascoste non sono mostrate.',
      runningInFolder: 'Contiene sessioni in esecuzione',
      sessionTimeNow: 'ora',
      sessionTimeMinutes: '{n} min fa',
      sessionTimeHours: '{n} h fa',
      sessionTimeDays: '{n} g fa',
      sessionTimeWeeks: '{n} sett fa',
      sessionTimeMonths: '{n} mesi fa',
      sessionTimeYears: '{n} anni fa',
      lastUsed: 'Ultimo utilizzo {when}',
      pinSession: 'Fissa sessione',
      unpinSession: 'Rimuovi dalle fissate',
      showMore: 'Mostra altre',
      showMoreLabel: 'Mostra altre {n} sessioni',
      workspace: 'Workspace',
      newSession: 'Nuova sessione',
      newSessionIn: 'Nuova sessione in {name}',
      addWorkspace: 'Aggiungi workspace',
      addWorkspaceFor: 'Aggiungi {name} come workspace',
      workspaceCreateFailed: 'Impossibile aggiungere {name} come workspace.',
      dismiss: 'Chiudi',
      expandProject: 'Espandi progetto ({n})',
      archiveSession: 'Archivia sessione',
      archiveFailed: 'Impossibile archiviare {name}.',
      settingsSaveFailed: 'Impossibile salvare le impostazioni explorer.',
    };

    const dictionaries = {
      zh: en, en, ja: en, es: en, fr: en, de: en, ru: en, pt: en, it,
    };

    const STYLE = `
.dsh-fs-root {
  --dsh-fs-row-height: 26px;
  display: flex;
  flex: none;
  flex-direction: column;
  min-height: 0;
  max-height: 100cqh;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 20px;
}

.dsh-fs-root[data-rail='true'] {
  flex: 1;
  align-items: center;
  max-height: none;
}

.dsh-fs-railButton {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  padding: 0;
  border: none;
  border-radius: var(--dsw-radius-md);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  cursor: pointer;
}

@media (hover: hover) {
  .dsh-fs-railButton:hover {
    background-color: var(--dsw-alias-interactive-bg-hover);
  }
}

.dsh-fs-railButton:focus-visible,
.dsh-fs-iconButton:focus-visible,
.dsh-fs-retry:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: -2px;
}

.dsh-fs-header {
  flex: none;
  display: flex;
  align-items: center;
  gap: 4px;
  height: 36px;
  padding-left: var(--dsh-sidebar-row-padding, 12px);
  padding-right: 1px;
  margin-right: -4px;
  box-sizing: border-box;
  color: var(--dsw-alias-label-tertiary);
}

.dsh-fs-title {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-fs-actions {
  flex: none;
  display: flex;
  align-items: center;
}

.dsh-fs-iconButton {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}

@media (hover: hover) {
  .dsh-fs-iconButton:hover:not(:disabled) {
    background: var(--dsw-alias-interactive-bg-hover);
  }
}

.dsh-fs-iconButton:disabled {
  opacity: 0.35;
  cursor: default;
}

.dsh-fs-refreshIcon {
  flex: none;
  display: block;
}

.dsh-fs-iconButton[data-busy='true'] .dsh-fs-refreshIcon {
  animation: dsh-fs-spin 0.9s linear infinite;
}

.dsh-fs-list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-x: hidden;
  overflow-y: auto;
  padding: 0 0 10px;
  scrollbar-gutter: stable;
}

.dsh-fs-tree,
.dsh-fs-group {
  list-style: none;
  margin: 0;
  padding: 0;
}

.dsh-fs-item {
  margin: 0;
  padding: 0;
  outline: none;
}

.dsh-fs-row {
  display: flex;
  align-items: center;
  gap: 6px;
  min-height: var(--dsh-fs-row-height);
  padding-right: 8px;
  box-sizing: border-box;
  border-radius: var(--dsw-radius-sm);
  color: var(--dsw-alias-label-primary);
  cursor: pointer;
  user-select: none;
}

@media (hover: hover) {
  .dsh-fs-row:hover {
    background-color: var(--dsw-alias-interactive-bg-hover);
  }
}

.dsh-fs-item:focus-visible > .dsh-fs-row {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: -2px;
}

.dsh-fs-chevron {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  color: var(--dsw-alias-label-tertiary);
  transition: transform 90ms var(--ds-ease-in-out, ease);
}

.dsh-fs-chevron[data-open='true'] {
  transform: rotate(90deg);
}

.dsh-fs-indent {
  flex: none;
  width: 16px;
  height: 16px;
}

.dsh-fs-folderIcon,
.dsh-fs-sessionIcon {
  flex: none;
  display: block;
  color: var(--dsw-alias-label-secondary);
}

.dsh-fs-folderIcon[data-open='true'] {
  color: var(--dsw-alias-label-primary);
}

.dsh-fs-workspaceRow .dsh-fs-folderIcon {
  color: var(--dsw-alias-brand-primary);
}

.dsh-fs-workspaceRow .dsh-fs-name {
  font-weight: 500;
}

.dsh-fs-workspaceBadge {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  color: var(--dsw-alias-brand-primary);
}

.dsh-fs-folderAction {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  padding: 0;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  opacity: 0.7;
}

.dsh-fs-folderAction:hover:not(:disabled) {
  opacity: 1;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}

.dsh-fs-folderAction:disabled {
  opacity: 0.4;
  cursor: default;
}

.dsh-fs-folderAction:focus-visible,
.dsh-fs-noticeClose:focus-visible,
.dsh-fs-projectToggle:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 1px;
}

.dsh-fs-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.dsh-fs-sessionRow .dsh-fs-name {
  color: var(--dsw-alias-label-secondary);
}

.dsh-fs-sessionRow[data-recency='old'] .dsh-fs-name {
  color: var(--dsw-alias-label-tertiary);
}

.dsh-fs-sessionTime {
  flex: none;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  line-height: 16px;
  white-space: nowrap;
}

.dsh-fs-sessionTime[data-running='true'] {
  color: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary));
}

@media (hover: hover) {
  .dsh-fs-sessionRow:hover .dsh-fs-name {
    color: var(--dsw-alias-label-primary);
  }
}

.dsh-fs-runningDot {
  flex: none;
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--dsw-alias-state-business-primary, var(--dsw-alias-brand-primary));
}

.dsh-fs-folderRunningDot {
  margin-left: 2px;
}

.dsh-fs-pinButton,
.dsh-fs-archiveButton {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 20px;
  height: 20px;
  padding: 0;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  cursor: pointer;
  opacity: 0;
}

.dsh-fs-pinButton[data-pinned='true'],
.dsh-fs-sessionRow:hover .dsh-fs-pinButton,
.dsh-fs-sessionRow:focus-within .dsh-fs-pinButton,
.dsh-fs-sessionRow:hover .dsh-fs-archiveButton,
.dsh-fs-sessionRow:focus-within .dsh-fs-archiveButton,
.dsh-fs-archiveButton[data-busy='true'] {
  opacity: 1;
}

.dsh-fs-pinButton[data-pinned='true'] {
  color: var(--dsw-alias-label-primary);
}

@media (hover: none) {
  .dsh-fs-pinButton,
  .dsh-fs-archiveButton {
    opacity: 1;
  }
}

@media (hover: hover) {
  .dsh-fs-pinButton:hover,
  .dsh-fs-archiveButton:hover:not(:disabled) {
    background: var(--dsw-alias-bg-layer-2);
    color: var(--dsw-alias-label-primary);
  }
}

.dsh-fs-pinButton:focus-visible,
.dsh-fs-archiveButton:focus-visible,
.dsh-fs-moreButton:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 1px;
}

.dsh-fs-pinDivider {
  display: flex;
  padding-right: 8px;
}

.dsh-fs-pinDivider > span {
  flex: 1 1 auto;
  border-top: 0.5px solid var(--dsw-alias-border-l2, var(--dsw-alias-border-l1));
  margin: 3px 0;
}

.dsh-fs-more {
  display: flex;
  align-items: center;
  min-height: var(--dsh-fs-row-height);
  padding-right: 8px;
}

.dsh-fs-moreButton {
  padding: 2px 4px;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
}

@media (hover: hover) {
  .dsh-fs-moreButton:hover {
    background: var(--dsw-alias-bg-layer-2);
    color: var(--dsw-alias-label-primary);
  }
}

.dsh-fs-archivedRow .dsh-fs-name {
  color: var(--dsw-alias-label-tertiary);
}

.dsh-fs-archivedRow {
  cursor: default;
}

.dsh-fs-selectedRow {
  background-color: var(--dsw-alias-interactive-bg-hover);
}

.dsh-fs-count {
  flex: none;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  line-height: 16px;
}

.dsh-fs-notice {
  flex: none;
  display: flex;
  align-items: flex-start;
  gap: 6px;
  margin: 0 4px 6px;
  padding: 6px 8px;
  border: 0.5px solid var(--dsw-alias-border-l2, var(--dsw-alias-border-l1));
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  line-height: 18px;
}

.dsh-fs-noticeText {
  flex: 1 1 auto;
  min-width: 0;
  overflow-wrap: anywhere;
}

.dsh-fs-noticeClose {
  flex: none;
  padding: 0 4px;
  border: none;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  cursor: pointer;
}

.dsh-fs-projectToggle {
  padding: 2px 4px;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font: inherit;
  font-size: 12px;
  line-height: 18px;
  cursor: pointer;
}

.dsh-fs-projectToggle:hover {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
}

.dsh-fs-settings {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0 4px 8px;
  padding: 10px;
  border: 0.5px solid var(--dsw-alias-border-l2, var(--dsw-alias-border-l1));
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
  line-height: 18px;
}

.dsh-fs-check {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}

.dsh-fs-check input {
  flex: none;
  margin: 0;
  accent-color: var(--dsw-alias-brand-primary);
}

.dsh-fs-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  color: var(--dsw-alias-label-secondary);
}

.dsh-fs-input {
  width: 100%;
  box-sizing: border-box;
  height: 28px;
  padding: 0 8px;
  border: 0.5px solid var(--dsw-alias-border-l2, var(--dsw-alias-border-l1));
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
}

.dsh-fs-input:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: -2px;
}

.dsh-fs-hint {
  margin: 0;
  color: var(--dsw-alias-label-tertiary);
  font-size: 11px;
  line-height: 16px;
}

.dsh-fs-settingsActions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
}

.dsh-fs-noteItem {
  list-style: none;
}

.dsh-fs-note {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  min-height: var(--dsh-fs-row-height);
  padding-right: 8px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  line-height: 18px;
}

.dsh-fs-noteError {
  color: var(--dsw-alias-label-secondary);
}

.dsh-fs-errorMessage {
  overflow-wrap: anywhere;
}

.dsh-fs-retry {
  flex: none;
  height: 22px;
  padding: 0 8px;
  border: 0.5px solid var(--dsw-alias-border-l2, var(--dsw-alias-border-l1));
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

.dsh-fs-spinner {
  flex: none;
  width: 12px;
  height: 12px;
  box-sizing: border-box;
  border: 2px solid var(--dsw-alias-border-l2, var(--dsw-alias-border-l1));
  border-top-color: var(--dsw-alias-brand-primary);
  border-radius: 50%;
  animation: dsh-fs-spin 0.8s linear infinite;
}

@keyframes dsh-fs-spin {
  to {
    transform: rotate(360deg);
  }
}

.dsh-fs-state {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 8px 12px 12px;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
}

.dsh-fs-stateTitle {
  margin: 0;
  font-size: 13px;
  line-height: 20px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}

.dsh-fs-stateBody,
.dsh-fs-stateDetail {
  margin: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-tertiary);
  overflow-wrap: anywhere;
}

.dsh-fs-stateRow {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.dsh-fs-button {
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  padding: 0 10px;
  border: 0.5px solid var(--dsw-alias-border-l2, var(--dsw-alias-border-l1));
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}

@media (hover: hover) {
  .dsh-fs-button:hover {
    background: var(--dsw-alias-bg-layer-2);
  }
}

.dsh-fs-button:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 1px;
}

@media (prefers-reduced-motion: reduce) {
  .dsh-fs-chevron {
    transition: none;
  }

  .dsh-fs-spinner,
  .dsh-fs-iconButton[data-busy='true'] .dsh-fs-refreshIcon {
    animation: none;
  }
}
`;

    function errorMessageOf(error) {
      if (error !== null && typeof error === 'object' && typeof error.message === 'string') return error.message;
      if (typeof error === 'string') return error;
      return '';
    }

    function isUnder(key, ancestor) {
      return key === ancestor || key.startsWith(ancestor + '/');
    }

    function stopNoteClick(event) {
      event.stopPropagation();
    }

    /** Normalize the explorer settings section read from the Host config form. */
    function settingsFromValue(value) {
      if (value === null || value === undefined || typeof value !== 'object') return { ...DEFAULT_SETTINGS };
      return {
        showHidden: value.showHidden === true,
        rootPath: typeof value.rootPath === 'string' ? value.rootPath : '',
      };
    }

    function readPinned() {
      try {
        if (typeof localStorage === 'undefined') return [];
        const raw = localStorage.getItem(PINNED_KEY);
        if (raw === null || raw === '') return [];
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return [];
        return parsed.filter(id => typeof id === 'string' && id !== '');
      } catch (error) {
        return [];
      }
    }

    function writePinned(ids) {
      try {
        if (typeof localStorage === 'undefined') return;
        localStorage.setItem(PINNED_KEY, JSON.stringify(ids));
      } catch (error) {
        // A browser that refuses local storage still gets the in-memory pins.
      }
    }

    /** Resolve the Session the main view shows, mirroring the sidebar's row marker. */
    function currentSessionIdOf(list) {
      if (list === null || list === undefined || list.byId === null || typeof list.byId !== 'object') return null;
      let session = Object.values(list.byId).find(row =>
        row !== null && typeof row === 'object' && row.retainedBy !== null && typeof row.retainedBy === 'object'
        && (row.retainedBy.mainView ?? 0) > 0);
      const seen = new Set();
      while (session !== undefined && (session.origin === 'subagent' || session.origin === 'side')
        && session.parentId !== undefined && !seen.has(session.id)) {
        seen.add(session.id);
        const parent = list.byId[session.parentId];
        if (parent === undefined) break;
        session = parent;
      }
      return session === undefined ? null : session.id;
    }

    function omitSubtree(map, root) {
      let removed = false;
      const next = {};
      for (const key of Object.keys(map)) {
        if (isUnder(key, root)) {
          removed = true;
          continue;
        }
        next[key] = map[key];
      }
      return removed ? next : map;
    }

    function omitDescendants(map, root) {
      let removed = false;
      const next = {};
      for (const key of Object.keys(map)) {
        if (key.startsWith(root + '/')) {
          removed = true;
          continue;
        }
        next[key] = map[key];
      }
      return removed ? next : map;
    }

    function normalizePath(value) {
      if (typeof value !== 'string' || value === '') return '';
      let path = value.replace(/\\/gu, '/');
      const windows = /^[A-Za-z]:/u.test(path);
      while (path.length > 1 && path.endsWith('/') && !(windows && path.length === 3)) {
        path = path.slice(0, -1);
      }
      return windows ? path.toLowerCase() : path;
    }

    function basenameOf(pathValue) {
      if (typeof pathValue !== 'string' || pathValue === '') return '';
      const trimmed = pathValue.replace(/[\\/]+$/u, '');
      if (trimmed === '') return pathValue;
      const parts = trimmed.split(/[\\/]/u);
      return parts[parts.length - 1] || trimmed;
    }

    function crumbsOf(listing) {
      if (listing === null || typeof listing !== 'object' || !Array.isArray(listing.crumbs)) return [];
      return listing.crumbs.filter(crumb =>
        crumb !== null && typeof crumb === 'object'
        && typeof crumb.path === 'string' && crumb.path !== ''
        && typeof crumb.name === 'string' && crumb.name !== '');
    }

    function emptyModel(status, fatalError) {
      return {
        status,
        fatalError: typeof fatalError === 'string' && fatalError !== '' ? fatalError : null,
        homePath: null,
        rootPath: null,
        parentPath: null,
        nodes: {},
        levels: {},
        expanded: {},
      };
    }

    /**
     * Replace one directory level with a fresh listing. Children that vanished
     * are dropped with their loaded subtrees; new children start unloaded. A
     * directory that stayed keeps its own expansion and loaded descendants.
     */
    function withListing(state, key, listing) {
      const entries = listing !== null && typeof listing === 'object' && Array.isArray(listing.entries)
        ? listing.entries
        : [];
      const old = state.levels[key];
      const oldChildren = old !== undefined && Array.isArray(old.children) ? old.children : [];
      const newChildren = [];
      const newNodes = {};
      const seen = new Set();
      for (const entry of entries) {
        if (entry === null || typeof entry !== 'object' || typeof entry.name !== 'string') continue;
        const childKey = key + '/' + entry.name;
        if (seen.has(childKey)) continue;
        seen.add(childKey);
        newChildren.push(childKey);
        newNodes[childKey] = {
          name: entry.name,
          path: typeof entry.path === 'string' && entry.path !== '' ? entry.path : childKey,
          hidden: entry.hidden === true,
        };
      }
      const oldSet = new Set(oldChildren);
      const newSet = new Set(newChildren);
      let levels = state.levels;
      let nodes = state.nodes;
      let expanded = state.expanded;
      for (const oldChild of oldChildren) {
        if (newSet.has(oldChild)) continue;
        levels = omitSubtree(levels, oldChild);
        nodes = omitSubtree(nodes, oldChild);
        expanded = omitSubtree(expanded, oldChild);
      }
      for (const child of newChildren) {
        if (oldSet.has(child)) continue;
        levels = omitSubtree(levels, child);
        nodes = omitSubtree(nodes, child);
        expanded = omitSubtree(expanded, child);
      }
      return {
        ...state,
        levels: {
          ...levels,
          [key]: { status: 'ready', children: newChildren, truncated: listing.truncated === true },
        },
        nodes: { ...nodes, ...newNodes },
        expanded,
      };
    }

    /**
     * Build the initial tree from a directory listing: that directory becomes
     * the root row, starts expanded, and its children come from the listing.
     */
    function modelFromListing(listing) {
      const crumbs = crumbsOf(listing);
      const listingPath = typeof listing.path === 'string' && listing.path !== ''
        ? listing.path
        : (crumbs.length > 0 ? crumbs[crumbs.length - 1].path : '');
      const last = crumbs.length > 0 ? crumbs[crumbs.length - 1] : null;
      const name = last !== null && last.path === listingPath ? last.name : basenameOf(listingPath);
      const homePath = typeof listing.home === 'string' && listing.home !== '' ? listing.home : null;
      const parentPath = crumbs.length > 1 ? crumbs[crumbs.length - 2].path : null;
      const state = {
        status: 'ready',
        fatalError: null,
        homePath,
        rootPath: listingPath,
        parentPath,
        nodes: {
          [ROOT_KEY]: { name: name || listingPath || '/', path: listingPath || '/', hidden: false },
        },
        levels: {},
        expanded: { [ROOT_KEY]: true },
      };
      return withListing(state, ROOT_KEY, listing);
    }

    /** Localized, compact age of a session, or an empty string without a timestamp. */
    function timeAgoOf(timestamp, now, t) {
      if (typeof timestamp !== 'number' || !Number.isFinite(timestamp) || timestamp <= 0) return '';
      const seconds = Math.max(0, Math.floor((now - timestamp) / 1000));
      if (seconds < 45) return t('sessionTimeNow');
      const minutes = Math.floor(seconds / 60);
      if (minutes < 60) return t('sessionTimeMinutes').replace('{n}', String(Math.max(1, minutes)));
      const hours = Math.floor(minutes / 60);
      if (hours < 24) return t('sessionTimeHours').replace('{n}', String(hours));
      const days = Math.floor(hours / 24);
      if (days < 7) return t('sessionTimeDays').replace('{n}', String(days));
      if (days < 30) return t('sessionTimeWeeks').replace('{n}', String(Math.floor(days / 7)));
      if (days < 365) return t('sessionTimeMonths').replace('{n}', String(Math.floor(days / 30)));
      return t('sessionTimeYears').replace('{n}', String(Math.floor(days / 365)));
    }

    /** The normalized folder and every ancestor path it belongs to. */
    function ancestorPathsOf(value) {
      const normalized = normalizePath(value);
      if (normalized === '') return [];
      const paths = new Set([normalized]);
      if (/^[a-z]:\//u.test(normalized)) {
        let current = normalized;
        while (current.length > 3) {
          const index = current.lastIndexOf('/');
          if (index <= 2) break;
          current = current.slice(0, index);
          paths.add(current);
        }
        paths.add(normalized.slice(0, 2) + '/');
      } else if (normalized.startsWith('/')) {
        let current = normalized;
        while (current.length > 1) {
          const index = current.lastIndexOf('/');
          if (index <= 0) break;
          current = current.slice(0, index);
          paths.add(current);
        }
        paths.add('/');
      }
      return [...paths];
    }

    /** Visible page size for one folder's active or archived sessions. */
    function sessionLimitOf(limits, key) {
      const value = limits !== null && typeof limits === 'object' ? limits[key] : undefined;
      return typeof value === 'number' && Number.isFinite(value) && value > SESSION_PAGE_SIZE
        ? Math.floor(value)
        : SESSION_PAGE_SIZE;
    }

    /** Split active sessions into pinned and paged visible rows. */
    function activeSessionsViewOf(sessions, pinnedIds, limit) {
      const pinned = [];
      const rest = [];
      for (const session of sessions) {
        if (pinnedIds instanceof Set && pinnedIds.has(session.id)) pinned.push(session);
        else rest.push(session);
      }
      const visible = rest.slice(0, limit);
      return { pinned, visible, remaining: rest.length - visible.length };
    }

    /** Page one folder's archived sessions. */
    function archivedSessionsViewOf(sessions, limit) {
      const visible = sessions.slice(0, limit);
      return { visible, remaining: sessions.length - visible.length };
    }

    /** Whether a loaded folder listing contains a `.git` entry. */
    function isGitProject(model, key) {
      const level = model.levels[key];
      if (level === undefined || !Array.isArray(level.children)) return false;
      return level.children.some(childKey => {
        const child = model.nodes[childKey];
        return child !== undefined && typeof child.name === 'string' && child.name.toLowerCase() === '.git';
      });
    }

    function visibleRowsOf(model, sessionGroups, showHidden, openArchived, pinnedIds, sessionLimits, openProjects) {
      const rows = [];
      const visit = (key, parentKey, depth) => {
        const node = model.nodes[key];
        if (node === undefined) return;
        const expanded = model.expanded[key] === true;
        rows.push({ kind: 'folder', key, parentKey, depth, expanded });
        if (!expanded) return;
        const level = model.levels[key];
        const rawChildren = level !== undefined && Array.isArray(level.children) ? level.children : [];
        const children = rawChildren.filter(childKey => {
          const child = model.nodes[childKey];
          return child !== undefined && (showHidden || child.hidden !== true);
        });
        const projectOpen = openProjects !== null && typeof openProjects === 'object' && openProjects[key] === true;
        if (!isGitProject(model, key) || projectOpen) {
          for (const child of children) visit(child, key, depth + 1);
        }
        const group = sessionGroups.get(normalizePath(node.path)) ?? EMPTY_SESSION_GROUP;
        const activeView = activeSessionsViewOf(group.active, pinnedIds, sessionLimitOf(sessionLimits, key));
        for (const session of activeView.pinned) {
          rows.push({ kind: 'session', key: SESSION_KEY_PREFIX + session.id, parentKey: key, depth: depth + 1, session, archived: false });
        }
        for (const session of activeView.visible) {
          rows.push({ kind: 'session', key: SESSION_KEY_PREFIX + session.id, parentKey: key, depth: depth + 1, session, archived: false });
        }
        if (group.archived.length > 0) {
          const archivedKey = ARCHIVED_KEY_PREFIX + key;
          const open = openArchived[archivedKey] === true;
          const archivedView = archivedSessionsViewOf(group.archived, sessionLimitOf(sessionLimits, archivedKey));
          rows.push({ kind: 'archivedGroup', key: archivedKey, parentKey: key, depth: depth + 1, expanded: open, count: group.archived.length });
          if (open) {
            for (const session of archivedView.visible) {
              rows.push({ kind: 'session', key: SESSION_KEY_PREFIX + session.id, parentKey: archivedKey, depth: depth + 2, session, archived: true });
            }
          }
        }
      };
      visit(ROOT_KEY, null, 1);
      return rows;
    }

    function ChevronIcon() {
      return h('svg', {
        width: 12, height: 12, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: 'false',
      }, h('path', {
        d: 'M5.75 3.5 10.25 8l-4.5 4.5', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.5, strokeLinecap: 'round', strokeLinejoin: 'round',
      }));
    }

    function FolderIcon({ open }) {
      return h('svg', {
        className: 'dsh-fs-folderIcon', width: 16, height: 16, viewBox: '0 0 20 20',
        'aria-hidden': true, focusable: 'false', 'data-open': open === true ? 'true' : 'false',
      }, h('path', {
        d: 'M2.75 5.5c0-.55.45-1 1-1h3.1c.28 0 .55.12.74.33l1.2 1.37h7.46c.55 0 1 .45 1 1v6.8c0 .55-.45 1-1 1H3.75c-.55 0-1-.45-1-1z',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinejoin: 'round',
      }));
    }

    function ChatIcon() {
      return h('svg', {
        className: 'dsh-fs-sessionIcon', width: 15, height: 15, viewBox: '0 0 16 16',
        'aria-hidden': true, focusable: 'false',
      }, h('path', {
        d: 'M3 4.25c0-.4.32-.75.72-.75h8.56c.4 0 .72.35.72.75v5.1c0 .4-.32.75-.72.75H7.9L5.2 12.4v-2.3H3.72c-.4 0-.72-.35-.72-.75z',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.4, strokeLinejoin: 'round',
      }));
    }

    function PinIcon() {
      return h('svg', {
        width: 13, height: 13, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: 'false',
      }, h('path', {
        d: 'M9.75 2.25 13.75 6.25 12.35 7.65 10.6 6.9 7.9 9.6 8.1 11.4 6.9 12.6 3.4 9.1 4.6 7.9 6.4 8.1 9.1 5.4 8.35 3.65zM6.6 11.4 3.5 14.5',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round',
      }));
    }

    function PlusIcon() {
      return h('svg', {
        width: 14, height: 14, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: 'false',
      }, h('path', {
        d: 'M8 3.25v9.5M3.25 8h9.5', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.5, strokeLinecap: 'round',
      }));
    }

    function WorkspaceIcon() {
      return h('svg', {
        width: 14, height: 14, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: 'false',
      }, h('path', {
        d: 'M2.25 5.25h11.5v7.5H2.25zM5.5 5.25V3.5h5v1.75M2.25 8.25h11.5',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.3, strokeLinejoin: 'round',
      }));
    }

    function AddWorkspaceIcon() {
      return h('svg', {
        width: 15, height: 15, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: 'false',
      }, h('path', {
        d: 'M2.25 4.5c0-.4.33-.75.75-.75h3.1c.25 0 .5.12.67.32l1.15 1.43h5.58c.42 0 .75.33.75.75v6.25c0 .42-.33.75-.75.75H3c-.42 0-.75-.33-.75-.75zM8 7.75v3.5M6.25 9.5h3.5',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.3, strokeLinejoin: 'round', strokeLinecap: 'round',
      }));
    }

    function RefreshIcon() {
      return h('svg', {
        className: 'dsh-fs-refreshIcon', width: 15, height: 15, viewBox: '0 0 16 16',
        'aria-hidden': true, focusable: 'false',
      }, h('path', {
        d: 'M13.2 8a5.2 5.2 0 1 1-1.6-3.76M13.2 3.2v3h-3', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round',
      }));
    }

    function UpIcon() {
      return h('svg', {
        width: 15, height: 15, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: 'false',
      }, h('path', {
        d: 'M8 12.5V3.75M4.5 7.25 8 3.75l3.5 3.5', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round',
      }));
    }

    function HomeIcon() {
      return h('svg', {
        width: 15, height: 15, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: 'false',
      }, h('path', {
        d: 'M2.5 7.5 8 2.75l5.5 4.75M4 6.75v6.25h8V6.75', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round',
      }));
    }

    function ArchiveIcon() {
      return h('svg', {
        width: 15, height: 15, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: 'false',
        style: { flex: 'none', display: 'block', color: 'currentColor' },
      }, h('path', {
        d: 'M2.5 4.25h11v2.5h-11zM3.5 6.75h9v5h-9zM6.25 8.75h3.5', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.4, strokeLinecap: 'round', strokeLinejoin: 'round',
      }));
    }

    function SettingsIcon() {
      return h('svg', {
        width: 15, height: 15, viewBox: '0 0 16 16', 'aria-hidden': true, focusable: 'false',
      }, h('path', {
        d: 'M2.5 4.5h11M2.5 8h11M2.5 11.5h11', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.4, strokeLinecap: 'round',
      }),
      h('circle', { cx: 5.5, cy: 4.5, r: 1.3, fill: 'var(--dsw-alias-bg-layer-1)', stroke: 'currentColor', strokeWidth: 1.3 }),
      h('circle', { cx: 10.5, cy: 8, r: 1.3, fill: 'var(--dsw-alias-bg-layer-1)', stroke: 'currentColor', strokeWidth: 1.3 }),
      h('circle', { cx: 6.5, cy: 11.5, r: 1.3, fill: 'var(--dsw-alias-bg-layer-1)', stroke: 'currentColor', strokeWidth: 1.3 }));
    }

    /** Rail glyph: a folder holding a small folder tree. */
    function FileSystemIcon({ size }) {
      const edge = typeof size === 'number' && size > 0 ? size : 18;
      return h('svg', {
        width: edge, height: edge, viewBox: '0 0 24 24', 'aria-hidden': true, focusable: 'false',
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round',
      },
        h('path', {
          d: 'M3.2 7.2c0-.7.55-1.25 1.25-1.25h3.3c.35 0 .68.14.92.4l1.33 1.45h8.8c.7 0 1.25.56 1.25 1.25v8.55c0 .7-.55 1.25-1.25 1.25h-14.35c-.7 0-1.25-.56-1.25-1.25z',
        }),
        h('path', {
          d: 'M12 10.3v2.3M12 12.6H9M12 12.6h3M9 12.6v1.8M15 12.6v1.8', strokeWidth: 1.4,
        }),
        h('circle', { cx: 12, cy: 9.3, r: 1.15, fill: 'currentColor', stroke: 'none' }),
        h('circle', { cx: 9, cy: 15.2, r: 1.05, fill: 'currentColor', stroke: 'none' }),
        h('circle', { cx: 15, cy: 15.2, r: 1.05, fill: 'currentColor', stroke: 'none' }),
      );
    }

    /**
     * The sidebar explorer: the root folder is the current directory, expanded
     * into lazily listed subfolders and the sessions started in each folder.
     * @param props - the slot owner props, locale translator, framework hooks,
     *   and the injected directory lister and session opener.
     */
    function ExplorerSection(props) {
      const t = useCallback((key) => {
        const translated = typeof props.t === 'function' ? props.t(key) : undefined;
        return translated !== undefined ? translated : (en[key] !== undefined ? en[key] : key);
      }, [props.t]);
      const listDirectory = typeof props.listDirectory === 'function' ? props.listDirectory : null;
      const openSession = typeof props.openSession === 'function' ? props.openSession : null;
      const createWorkspace = typeof props.createWorkspace === 'function' ? props.createWorkspace : null;
      const startSessionInWorkspace = typeof props.startSession === 'function' ? props.startSession : null;
      const archiveSession = typeof props.archiveSession === 'function' ? props.archiveSession : null;
      const settingsForm = props.settingsForm !== null && typeof props.settingsForm === 'object'
        && typeof props.settingsForm.getSnapshot === 'function'
        ? props.settingsForm
        : null;
      const wide = props.wide !== false;

      const initialFormSnapshot = settingsForm === null ? null : settingsForm.getSnapshot();
      const initialSettingsReady = initialFormSnapshot === null || initialFormSnapshot.status !== 'loading';
      const initialSettings = initialFormSnapshot !== null && initialFormSnapshot.status === 'ready'
        ? settingsFromValue(initialFormSnapshot.value)
        : { ...DEFAULT_SETTINGS };
      const initialSettingsWritable = initialFormSnapshot !== null
        && initialFormSnapshot.status === 'ready' && initialFormSnapshot.writable !== false;

      const useSessionsHook = typeof props.useSessions === 'function'
        ? props.useSessions
        : (selector) => selector(EMPTY_SESSIONS);
      const useWorkspacesHook = typeof props.useWorkspaces === 'function'
        ? props.useWorkspaces
        : (selector) => selector(EMPTY_WORKSPACES);
      const sessionState = useSessionsHook(state => state) ?? EMPTY_SESSIONS;
      const workspaceState = useWorkspacesHook(state => state) ?? EMPTY_WORKSPACES;

      const workspaceReady = workspaceState.phase === undefined || workspaceState.phase === 'ready';

      /** Registered Workspaces by normalized main folder path. */
      const workspacesByPath = useMemo(() => {
        const map = new Map();
        const items = Array.isArray(workspaceState.items) ? workspaceState.items : [];
        for (const item of items) {
          if (item === null || item === undefined || typeof item !== 'object') continue;
          if (typeof item.workspaceId !== 'string' || typeof item.path !== 'string') continue;
          const key = normalizePath(item.path);
          if (key === '' || map.has(key)) continue;
          map.set(key, item);
        }
        return map;
      }, [workspaceState]);

      /**
       * Sessions grouped under the normalized folder they were started in,
       * kept apart as active and archived buckets.
       */
      const sessionsByPath = useMemo(() => {
        const map = new Map();
        const archived = new Set(Array.isArray(workspaceState.archivedSessionIds) ? workspaceState.archivedSessionIds : []);
        const ids = Array.isArray(sessionState.ids) ? sessionState.ids : [];
        const byId = sessionState.byId !== null && typeof sessionState.byId === 'object' ? sessionState.byId : {};
        for (const id of ids) {
          const session = byId[id];
          if (session === null || session === undefined || typeof session !== 'object') continue;
          if (typeof session.id !== 'string') continue;
          if (typeof session.cwd !== 'string' || session.cwd === '') continue;
          if (session.origin === 'subagent' || session.origin === 'side') continue;
          if (session.blank === true) continue;
          const key = normalizePath(session.cwd);
          if (key === '') continue;
          let bucket = map.get(key);
          if (bucket === undefined) {
            bucket = { active: [], archived: [] };
            map.set(key, bucket);
          }
          if (archived.has(session.id)) bucket.archived.push(session);
          else bucket.active.push(session);
        }
        for (const bucket of map.values()) {
          for (const list of [bucket.active, bucket.archived]) {
            list.sort((left, right) => {
              const leftTime = typeof left.updatedAt === 'number' ? left.updatedAt : 0;
              const rightTime = typeof right.updatedAt === 'number' ? right.updatedAt : 0;
              if (leftTime !== rightTime) return rightTime - leftTime;
              return String(left.displayTitle ?? '').localeCompare(String(right.displayTitle ?? ''));
            });
          }
        }
        return map;
      }, [sessionState, workspaceState]);

      const currentSessionId = useMemo(() => currentSessionIdOf(sessionState), [sessionState]);

      /** Folders and their ancestors that contain at least one running session. */
      const runningFolderPaths = useMemo(() => {
        const paths = new Set();
        for (const [key, group] of sessionsByPath) {
          const running = group.active.some(session => session.running === true)
            || group.archived.some(session => session.running === true);
          if (!running) continue;
          for (const ancestor of ancestorPathsOf(key)) paths.add(ancestor);
        }
        return paths;
      }, [sessionsByPath]);

      const useSectionScrollerHook = typeof props.useSectionScroller === 'function'
        ? props.useSectionScroller
        : () => null;
      const sectionScroller = useSectionScrollerHook();
      const bindScrollerRef = sectionScroller !== null && sectionScroller !== undefined
        && typeof sectionScroller.bindScrollerRef === 'function'
        ? sectionScroller.bindScrollerRef
        : undefined;

      const [settings, setSettings] = useState(initialSettings);
      const [settingsReady, setSettingsReady] = useState(initialSettingsReady);
      const [settingsWritable, setSettingsWritable] = useState(initialSettingsWritable);
      const [settingsOpen, setSettingsOpen] = useState(false);
      const [rootDraft, setRootDraft] = useState(initialSettings.rootPath);
      const [openArchived, setOpenArchived] = useState({});
      const [pinnedIds, setPinnedIds] = useState(readPinned);
      const pinnedSet = useMemo(() => new Set(pinnedIds), [pinnedIds]);
      const [sessionLimits, setSessionLimits] = useState({});
      const [openProjects, setOpenProjects] = useState({});
      const [workspaceBusy, setWorkspaceBusy] = useState({});
      const [archivingIds, setArchivingIds] = useState({});
      const [notice, setNotice] = useState(null);
      const [now, setNow] = useState(() => Date.now());
      const [model, setModel] = useState(() => emptyModel('loading'));
      const modelRef = useRef(model);
      modelRef.current = model;
      const [focusedKey, setFocusedKey] = useState(null);
      const [rootRequest, setRootRequest] = useState(null);
      const controllersRef = useRef(new Map());
      const tokensRef = useRef(new Map());
      const rowRefs = useRef(new Map());
      const lastRequestedPathRef = useRef(undefined);
      const rootInitializedRef = useRef(false);
      const settingsButtonRef = useRef(null);
      const settingsPanelRef = useRef(null);
      const focusAfterPinRef = useRef(null);

      useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 60000);
        return () => clearInterval(timer);
      }, []);

      useEffect(() => {
        if (!settingsOpen) return undefined;
        const panel = settingsPanelRef.current;
        if (panel === null || typeof panel.querySelector !== 'function') return undefined;
        const first = panel.querySelector('input, button, select, textarea');
        if (first !== null && typeof first.focus === 'function') first.focus();
        return undefined;
      }, [settingsOpen]);

      useEffect(() => {
        if (settingsOpen) setRootDraft(settings.rootPath);
      }, [settingsOpen, settings.rootPath]);

      const abortTree = useCallback((root) => {
        for (const [key, controller] of controllersRef.current) {
          if (!isUnder(key, root)) continue;
          controller.abort();
          controllersRef.current.delete(key);
          tokensRef.current.delete(key);
        }
      }, []);
      const abortAll = useCallback(() => { abortTree(ROOT_KEY); }, [abortTree]);

      useEffect(() => () => { abortAll(); }, [abortAll]);

      useEffect(() => {
        if (settingsForm === null) {
          setSettingsWritable(false);
          setSettingsReady(true);
          return undefined;
        }
        const sync = () => {
          const snapshot = settingsForm.getSnapshot();
          if (snapshot.status === 'ready') {
            setSettings(settingsFromValue(snapshot.value));
            setSettingsWritable(snapshot.writable !== false);
            setSettingsReady(true);
          } else if (snapshot.status === 'unavailable') {
            setSettingsWritable(false);
            setSettingsReady(true);
          }
        };
        sync();
        const unsubscribe = settingsForm.subscribe(sync);
        return typeof unsubscribe === 'function' ? unsubscribe : undefined;
      }, [settingsForm]);

      useEffect(() => {
        if (!settingsReady || rootInitializedRef.current) return;
        rootInitializedRef.current = true;
        const rootPath = settings.rootPath.trim() === '' ? undefined : settings.rootPath.trim();
        lastRequestedPathRef.current = rootPath;
        setRootRequest({ path: rootPath, seq: 0 });
      }, [settingsReady, settings.rootPath]);

      useEffect(() => {
        if (!wide || rootRequest === null) return undefined;
        let disposed = false;
        const controller = new AbortController();
        setModel(emptyModel('loading'));
        setFocusedKey(null);
        if (typeof listDirectory !== 'function') {
          setModel(emptyModel('error', ''));
          return () => { controller.abort(); };
        }
        (async () => {
          try {
            const listing = await listDirectory(rootRequest.path, controller.signal);
            if (disposed || controller.signal.aborted) return;
            setModel(modelFromListing(listing));
            setFocusedKey(ROOT_KEY);
          } catch (error) {
            if (disposed || controller.signal.aborted) return;
            setModel(emptyModel('error', errorMessageOf(error)));
          }
        })();
        return () => {
          disposed = true;
          controller.abort();
        };
      }, [listDirectory, rootRequest, wide]);

      const navigateTo = useCallback((path) => {
        lastRequestedPathRef.current = path;
        abortAll();
        setOpenArchived({});
        setSessionLimits({});
        setOpenProjects({});
        setRootRequest(previous => ({ path, seq: (previous === null ? 0 : previous.seq) + 1 }));
      }, [abortAll]);
      const retryInitial = useCallback(() => {
        navigateTo(lastRequestedPathRef.current);
      }, [navigateTo]);

      const loadLevel = useCallback(async (key) => {
        if (typeof listDirectory !== 'function') return;
        const node = modelRef.current.nodes[key];
        if (node === undefined) return;
        const previous = controllersRef.current.get(key);
        if (previous !== undefined) previous.abort();
        const controller = new AbortController();
        controllersRef.current.set(key, controller);
        const token = {};
        tokensRef.current.set(key, token);
        setModel((state) => {
          const old = state.levels[key];
          return {
            ...state,
            levels: {
              ...state.levels,
              [key]: old === undefined ? { status: 'loading' } : { ...old, status: 'loading' },
            },
          };
        });
        try {
          const listing = await listDirectory(node.path, controller.signal);
          if (controller.signal.aborted || tokensRef.current.get(key) !== token) return;
          setModel((state) => withListing(state, key, listing));
        } catch (error) {
          if (controller.signal.aborted || tokensRef.current.get(key) !== token) return;
          const message = errorMessageOf(error);
          setModel((state) => {
            const old = state.levels[key];
            return {
              ...state,
              levels: {
                ...state.levels,
                [key]: {
                  ...(old === undefined ? { children: [] } : old),
                  status: 'error',
                  error: message,
                },
              },
            };
          });
        } finally {
          if (controllersRef.current.get(key) === controller) {
            controllersRef.current.delete(key);
            if (tokensRef.current.get(key) === token) tokensRef.current.delete(key);
          }
        }
      }, [listDirectory]);

      const expandKey = useCallback((key) => {
        if (modelRef.current.nodes[key] === undefined) return;
        if (modelRef.current.expanded[key] === true) return;
        setModel((state) => ({ ...state, expanded: { ...state.expanded, [key]: true } }));
        void loadLevel(key);
      }, [loadLevel]);

      const collapseKey = useCallback((key) => {
        abortTree(key);
        setOpenArchived((state) => {
          const archivedKey = ARCHIVED_KEY_PREFIX + key;
          if (state[archivedKey] !== true) return state;
          const next = { ...state };
          delete next[archivedKey];
          return next;
        });
        setOpenProjects((state) => {
          let changed = false;
          const next = {};
          for (const projectKey of Object.keys(state)) {
            if (isUnder(projectKey, key)) {
              changed = true;
              continue;
            }
            next[projectKey] = state[projectKey];
          }
          return changed ? next : state;
        });
        setModel((state) => {
          if (state.expanded[key] !== true) return state;
          return {
            ...state,
            expanded: omitSubtree(state.expanded, key),
            levels: omitSubtree(state.levels, key),
            nodes: omitDescendants(state.nodes, key),
          };
        });
        setFocusedKey((current) =>
          current !== null && isUnder(current, key) ? key : current);
      }, [abortTree]);

      const toggleKey = useCallback((key) => {
        if (modelRef.current.expanded[key] === true) collapseKey(key);
        else expandKey(key);
      }, [expandKey, collapseKey]);

      const retryKey = useCallback((key) => { void loadLevel(key); }, [loadLevel]);

      const refreshVisible = useCallback(() => {
        if (modelRef.current.status !== 'ready') return;
        if (modelRef.current.nodes[ROOT_KEY] !== undefined) void loadLevel(ROOT_KEY);
        for (const key of Object.keys(modelRef.current.expanded)) {
          if (key !== ROOT_KEY) void loadLevel(key);
        }
      }, [loadLevel]);

      const focusNode = useCallback((key) => {
        const element = rowRefs.current.get(key);
        if (element === undefined) return;
        setFocusedKey(key);
        if (typeof element.focus === 'function') element.focus();
      }, []);

      useEffect(() => {
        const target = focusAfterPinRef.current;
        if (target === null) return;
        focusAfterPinRef.current = null;
        if (rowRefs.current.has(target.sessionKey)) focusNode(target.sessionKey);
        else if (typeof target.fallbackKey === 'string') focusNode(target.fallbackKey);
      }, [pinnedIds, focusNode]);

      const openSessionRow = useCallback((sessionId) => {
        if (typeof openSession === 'function') openSession(sessionId);
      }, [openSession]);

      const customRoot = settings.rootPath.trim();
      const startRoot = customRoot === '' ? model.homePath : customRoot;
      const goHome = useCallback(() => {
        navigateTo(startRoot === null ? undefined : startRoot);
      }, [startRoot, navigateTo]);
      const goUp = useCallback(() => {
        if (model.parentPath !== null) navigateTo(model.parentPath);
      }, [model.parentPath, navigateTo]);

      const visibleRows = useMemo(
        () => visibleRowsOf(model, sessionsByPath, settings.showHidden, openArchived, pinnedSet, sessionLimits, openProjects),
        [model, sessionsByPath, settings.showHidden, openArchived, pinnedSet, sessionLimits, openProjects],
      );
      const activeKey = useMemo(() => {
        if (focusedKey !== null && visibleRows.some(row => row.key === focusedKey)) return focusedKey;
        return visibleRows.length > 0 ? visibleRows[0].key : null;
      }, [visibleRows, focusedKey]);
      const busy = Object.keys(model.levels).some(key => model.levels[key].status === 'loading');
      const atStart = startRoot !== null && model.rootPath !== null
        && normalizePath(model.rootPath) === normalizePath(startRoot);

      if (!wide) {
        return h('div', { className: 'dsh-fs-root', 'data-rail': 'true' },
          h('style', null, STYLE),
          h('button', {
            type: 'button',
            className: 'dsh-fs-railButton',
            'aria-label': t('explorer'),
            title: t('explorer'),
            onClick: () => {
              if (typeof props.expandSidebar === 'function') props.expandSidebar();
            },
          }, h(FileSystemIcon, { size: 18 })),
        );
      }

      const toggleArchived = (archivedKey) => {
        const open = openArchived[archivedKey] === true;
        if (open && focusedKey !== null) {
          const focusedRow = visibleRows.find(row => row.key === focusedKey);
          if (focusedRow !== undefined && focusedRow.parentKey === archivedKey) setFocusedKey(archivedKey);
        }
        setOpenArchived((state) => {
          if (state[archivedKey] === true) {
            const next = { ...state };
            delete next[archivedKey];
            return next;
          }
          return { ...state, [archivedKey]: true };
        });
      };

      const persistSetting = (field, value) => {
        if (settingsForm === null || typeof settingsForm.set !== 'function') {
          setNotice({ text: t('settingsSaveFailed'), detail: '' });
          return;
        }
        let pending;
        try {
          pending = settingsForm.set(field, value);
        } catch (error) {
          setNotice({ text: t('settingsSaveFailed'), detail: errorMessageOf(error) });
          return;
        }
        Promise.resolve(pending).then((accepted) => {
          if (accepted !== false) return;
          setNotice({ text: t('settingsSaveFailed'), detail: '' });
          const snapshot = settingsForm.getSnapshot();
          if (snapshot.status === 'ready') setSettings(settingsFromValue(snapshot.value));
        }).catch((error) => {
          setNotice({ text: t('settingsSaveFailed'), detail: errorMessageOf(error) });
          const snapshot = settingsForm.getSnapshot();
          if (snapshot.status === 'ready') setSettings(settingsFromValue(snapshot.value));
        });
      };

      const toggleShowHidden = (event) => {
        const showHidden = event.target.checked === true;
        setSettings(state => ({ ...state, showHidden }));
        persistSetting('showHidden', showHidden);
      };

      const focusSettingsButton = () => {
        const button = settingsButtonRef.current;
        if (button !== null && button !== undefined && typeof button.focus === 'function') button.focus();
      };

      const applySettings = () => {
        if (!settingsReady || !settingsWritable) return;
        const rootPath = rootDraft.trim();
        const rootChanged = normalizePath(rootPath) !== normalizePath(settings.rootPath);
        setSettings(state => ({ ...state, rootPath }));
        persistSetting('rootPath', rootPath);
        setSettingsOpen(false);
        focusSettingsButton();
        if (rootChanged) navigateTo(rootPath === '' ? undefined : rootPath);
      };

      const togglePinned = (sessionId, folderKey) => {
        focusAfterPinRef.current = { sessionKey: SESSION_KEY_PREFIX + sessionId, fallbackKey: folderKey };
        setPinnedIds((state) => {
          const next = state.includes(sessionId)
            ? state.filter(id => id !== sessionId)
            : [...state, sessionId];
          writePinned(next);
          return next;
        });
      };

      const showMoreSessions = (limitKey) => {
        setSessionLimits((state) => ({
          ...state,
          [limitKey]: sessionLimitOf(state, limitKey) + SESSION_PAGE_SIZE,
        }));
      };

      const openProject = (key) => {
        setOpenProjects((state) => ({ ...state, [key]: true }));
      };

      const addWorkspaceFor = async (folderKey, path, name) => {
        if (typeof createWorkspace !== 'function') return;
        setWorkspaceBusy((state) => ({ ...state, [folderKey]: true }));
        setNotice(null);
        try {
          await createWorkspace(path);
        } catch (error) {
          setNotice({
            text: t('workspaceCreateFailed').replace('{name}', name),
            detail: errorMessageOf(error),
          });
        } finally {
          setWorkspaceBusy((state) => {
            if (state[folderKey] !== true) return state;
            const next = { ...state };
            delete next[folderKey];
            return next;
          });
        }
      };

      const archiveSessionRow = async (sessionId, title) => {
        if (typeof archiveSession !== 'function') return;
        setArchivingIds((state) => ({ ...state, [sessionId]: true }));
        setNotice(null);
        try {
          await archiveSession(sessionId);
        } catch (error) {
          setNotice({
            text: t('archiveFailed').replace('{name}', title),
            detail: errorMessageOf(error),
          });
        } finally {
          setArchivingIds((state) => {
            if (state[sessionId] !== true) return state;
            const next = { ...state };
            delete next[sessionId];
            return next;
          });
        }
      };

      const handleRowKeyDown = (event, key) => {
        if (event.target !== event.currentTarget) return;
        const index = visibleRows.findIndex(row => row.key === key);
        if (index < 0) return;
        const current = visibleRows[index];
        const moveTo = (nextKey) => {
          if (typeof nextKey !== 'string') return;
          event.preventDefault();
          event.stopPropagation();
          focusNode(nextKey);
        };
        switch (event.key) {
          case 'ArrowDown':
            moveTo(index + 1 < visibleRows.length ? visibleRows[index + 1].key : null);
            break;
          case 'ArrowUp':
            moveTo(index > 0 ? visibleRows[index - 1].key : null);
            break;
          case 'Home':
            moveTo(visibleRows[0].key);
            break;
          case 'End':
            moveTo(visibleRows[visibleRows.length - 1].key);
            break;
          case 'ArrowRight': {
            if (current.kind === 'archivedGroup') {
              if (current.expanded !== true) {
                event.preventDefault();
                event.stopPropagation();
                toggleArchived(key);
              } else {
                const next = visibleRows[index + 1];
                moveTo(next !== undefined && next.parentKey === key ? next.key : null);
              }
              break;
            }
            if (current.kind !== 'folder') break;
            if (modelRef.current.expanded[key] !== true) {
              event.preventDefault();
              event.stopPropagation();
              expandKey(key);
            } else {
              const next = visibleRows[index + 1];
              moveTo(next !== undefined && next.parentKey === key ? next.key : null);
            }
            break;
          }
          case 'ArrowLeft': {
            event.preventDefault();
            event.stopPropagation();
            if (current.kind === 'archivedGroup' && current.expanded === true) {
              toggleArchived(key);
              break;
            }
            if (current.kind === 'folder' && modelRef.current.expanded[key] === true) {
              collapseKey(key);
            } else {
              moveTo(current.parentKey);
            }
            break;
          }
          case 'Enter':
          case ' ': 
            event.preventDefault();
            event.stopPropagation();
            if (current.kind === 'session') {
              if (current.archived !== true) openSessionRow(current.session.id);
            } else if (current.kind === 'archivedGroup') toggleArchived(key);
            else toggleKey(key);
            break;
          default:
            break;
        }
      };

      const renderSessionRow = (session, depth, archived, folderKey) => {
        const sessionKey = SESSION_KEY_PREFIX + session.id;
        const selected = session.id === currentSessionId;
        const title = typeof session.displayTitle === 'string' && session.displayTitle !== ''
          ? session.displayTitle
          : t('untitled');
        const pinned = archived !== true && pinnedSet.has(session.id);
        const running = session.running === true;
        const stamp = typeof session.updatedAt === 'number' && Number.isFinite(session.updatedAt)
          ? session.updatedAt
          : null;
        const age = stamp === null ? Number.POSITIVE_INFINITY : now - stamp;
        const recency = running ? 'running' : (age < 86400000 ? 'recent' : 'old');
        const relative = timeAgoOf(stamp, now, t);
        const timeLabel = running ? t('running') : relative;
        const statusTitle = running ? t('running') : t('lastUsed').replace('{when}', relative);
        const dateTitle = stamp === null ? '' : new Date(stamp).toLocaleString();
        const archiving = archivingIds[session.id] === true;
        return h('li', {
          key: sessionKey,
          role: 'treeitem',
          className: 'dsh-fs-item dsh-fs-sessionItem' + (archived === true ? ' dsh-fs-archivedItem' : ''),
          'data-session-id': session.id,
          'data-archived': archived === true ? 'true' : undefined,
          'data-pinned': pinned ? 'true' : undefined,
          'aria-level': depth,
          'aria-selected': selected ? true : undefined,
          'aria-disabled': archived === true ? true : undefined,
          title: archived === true ? title + ' — ' + t('archivedHint') : title,
          tabIndex: sessionKey === activeKey ? 0 : -1,
          ref: (element) => {
            if (element === null) rowRefs.current.delete(sessionKey);
            else rowRefs.current.set(sessionKey, element);
          },
          onFocus: (event) => {
            if (event.target === event.currentTarget) setFocusedKey(sessionKey);
          },
          onClick: (event) => {
            event.stopPropagation();
            setFocusedKey(sessionKey);
            if (typeof event.currentTarget.focus === 'function') event.currentTarget.focus();
            if (archived !== true) openSessionRow(session.id);
          },
          onKeyDown: (event) => { handleRowKeyDown(event, sessionKey); },
        },
          h('div', {
            className: 'dsh-fs-row dsh-fs-sessionRow' + (archived === true ? ' dsh-fs-archivedRow' : '') + (selected ? ' dsh-fs-selectedRow' : ''),
            'data-recency': recency,
            'data-pinned': pinned ? 'true' : undefined,
            style: { paddingLeft: 8 + (depth - 1) * 12 },
          },
            h('span', { className: 'dsh-fs-indent', 'aria-hidden': true }),
            h(ChatIcon),
            h('span', { className: 'dsh-fs-name' }, title),
            timeLabel !== ''
              ? h('span', {
                className: 'dsh-fs-sessionTime',
                'data-running': running ? 'true' : undefined,
                title: dateTitle === '' ? statusTitle : statusTitle + ' · ' + dateTitle,
              }, timeLabel)
              : null,
            archived !== true
              ? h('button', {
                type: 'button',
                className: 'dsh-fs-archiveButton',
                'data-busy': archiving ? 'true' : undefined,
                'aria-label': t('archiveSession'),
                'aria-busy': archiving ? true : undefined,
                title: t('archiveSession'),
                disabled: archiving || typeof archiveSession !== 'function',
                onClick: (event) => {
                  event.stopPropagation();
                  void archiveSessionRow(session.id, title);
                },
              }, archiving
                ? h('span', { className: 'dsh-fs-spinner', 'aria-hidden': true })
                : h(ArchiveIcon))
              : null,
            archived !== true
              ? h('button', {
                type: 'button',
                className: 'dsh-fs-pinButton',
                'data-pinned': pinned ? 'true' : 'false',
                'aria-label': pinned ? t('unpinSession') : t('pinSession'),
                'aria-pressed': pinned,
                title: pinned ? t('unpinSession') : t('pinSession'),
                onClick: (event) => {
                  event.stopPropagation();
                  togglePinned(session.id, folderKey);
                },
              }, h(PinIcon))
              : null,
            running
              ? h('span', { className: 'dsh-fs-runningDot', role: 'img', 'aria-label': t('running'), title: t('running') })
              : null,
          ),
        );
      };

      const renderArchivedGroupRow = (archivedKey, sessions, depth, open, folderKey, view) => {
        const row = h('div', {
          className: 'dsh-fs-row dsh-fs-archivedGroupRow',
          style: { paddingLeft: 8 + (depth - 1) * 12 },
        },
          h('span', { className: 'dsh-fs-chevron', 'data-open': open ? 'true' : 'false' }, h(ChevronIcon)),
          h(ArchiveIcon),
          h('span', { className: 'dsh-fs-name' }, t('archived')),
          h('span', { className: 'dsh-fs-count' }, String(sessions.length)),
        );
        return h('li', {
          key: archivedKey,
          role: 'treeitem',
          className: 'dsh-fs-item dsh-fs-archivedItem',
          'data-archived-group': archivedKey,
          'aria-expanded': open,
          'aria-level': depth,
          'aria-label': t('archived') + ' (' + sessions.length + ')',
          title: t('archived'),
          tabIndex: archivedKey === activeKey ? 0 : -1,
          ref: (element) => {
            if (element === null) rowRefs.current.delete(archivedKey);
            else rowRefs.current.set(archivedKey, element);
          },
          onFocus: (event) => {
            if (event.target === event.currentTarget) setFocusedKey(archivedKey);
          },
          onClick: (event) => {
            event.stopPropagation();
            setFocusedKey(archivedKey);
            if (typeof event.currentTarget.focus === 'function') event.currentTarget.focus();
            toggleArchived(archivedKey);
          },
          onKeyDown: (event) => { handleRowKeyDown(event, archivedKey); },
        },
          row,
          open && sessions.length > 0
            ? h('ul', { role: 'group', className: 'dsh-fs-group' },
              view.visible.map(session => renderSessionRow(session, depth + 1, true, folderKey)),
              renderMoreRow(archivedKey, view.remaining, depth + 1),
            )
            : null,
        );
      };

      const renderMoreRow = (limitKey, remaining, depth) => {
        if (remaining <= 0) return null;
        const moreLabel = t('showMoreLabel').replace('{n}', String(Math.min(SESSION_PAGE_SIZE, remaining)));
        return h('li', {
          key: 'dsh-fs-more:' + limitKey,
          role: 'none',
          className: 'dsh-fs-noteItem',
        },
          h('div', { className: 'dsh-fs-more', style: { paddingLeft: 8 + (depth - 1) * 12 + 43 } },
            h('button', {
              type: 'button',
              className: 'dsh-fs-moreButton',
              'aria-label': moreLabel,
              title: moreLabel,
              onClick: (event) => {
                event.stopPropagation();
                showMoreSessions(limitKey);
              },
            }, t('showMore')),
          ),
        );
      };

      const renderProjectToggle = (key, count, depth) => {
        const label = t('expandProject').replace('{n}', String(count));
        return h('li', {
          key: PROJECT_KEY_PREFIX + key,
          role: 'none',
          className: 'dsh-fs-noteItem',
        },
          h('div', {
            className: 'dsh-fs-note',
            style: { paddingLeft: 8 + (depth - 1) * 12 + 43 },
            onClick: stopNoteClick,
          },
            h('button', {
              type: 'button',
              className: 'dsh-fs-projectToggle',
              onClick: (event) => {
                event.stopPropagation();
                openProject(key);
              },
            }, label),
          ),
        );
      };

      const renderNode = (key, depth) => {
        const node = model.nodes[key];
        if (node === undefined) return null;
        const level = model.levels[key];
        const expanded = model.expanded[key] === true;
        const rawChildren = expanded && level !== undefined && Array.isArray(level.children) ? level.children : [];
        const children = rawChildren.filter((childKey) => {
          const child = model.nodes[childKey];
          return child !== undefined && (settings.showHidden || child.hidden !== true);
        });
        const project = isGitProject(model, key);
        const projectOpen = openProjects[key] === true;
        const showChildren = !project || projectOpen;
        const childrenToRender = showChildren ? children : [];
        const sessionGroup = expanded
          ? (sessionsByPath.get(normalizePath(node.path)) ?? EMPTY_SESSION_GROUP)
          : EMPTY_SESSION_GROUP;
        const activeSessions = sessionGroup.active;
        const archivedSessions = sessionGroup.archived;
        const archivedKey = ARCHIVED_KEY_PREFIX + key;
        const archivedOpen = openArchived[archivedKey] === true;
        const loading = expanded && rawChildren.length === 0 && (level === undefined || level.status === 'loading');
        const failed = expanded && level !== undefined && level.status === 'error';
        const empty = expanded && level !== undefined && level.status === 'ready'
          && children.length === 0 && activeSessions.length === 0 && archivedSessions.length === 0;
        const truncated = expanded && level !== undefined && level.status === 'ready' && level.truncated === true;
        const hiddenOnlyEmpty = empty && rawChildren.length > 0 && settings.showHidden !== true;
        const childIndent = 8 + depth * 12;
        const nodeKey = normalizePath(node.path);
        const hasRunning = runningFolderPaths.has(nodeKey);
        const workspace = workspaceReady ? workspacesByPath.get(nodeKey) : undefined;
        const workspaceIsBusy = workspaceBusy[nodeKey] === true;
        const activeView = activeSessionsViewOf(activeSessions, pinnedSet, sessionLimitOf(sessionLimits, key));
        const archivedView = archivedSessionsViewOf(archivedSessions, sessionLimitOf(sessionLimits, archivedKey));
        const notes = [];
        if (loading) {
          notes.push(h('li', { key: 'loading', role: 'none', className: 'dsh-fs-noteItem' },
            h('div', { className: 'dsh-fs-note', style: { paddingLeft: childIndent }, role: 'status', onClick: stopNoteClick },
              h('span', { className: 'dsh-fs-spinner', 'aria-hidden': true }),
              h('span', null, t('loading')),
            ),
          ));
        }
        if (failed) {
          notes.push(h('li', { key: 'failed', role: 'none', className: 'dsh-fs-noteItem' },
            h('div', { className: 'dsh-fs-note dsh-fs-noteError', style: { paddingLeft: childIndent }, role: 'alert', onClick: stopNoteClick },
              h('span', null, t('loadFailed')),
              typeof level.error === 'string' && level.error !== ''
                ? h('span', { className: 'dsh-fs-errorMessage' }, level.error)
                : null,
              h('button', {
                type: 'button',
                className: 'dsh-fs-retry',
                onClick: (event) => {
                  event.stopPropagation();
                  focusNode(key);
                  retryKey(key);
                },
              }, t('retry')),
            ),
          ));
        }
        if (empty) {
          notes.push(h('li', { key: 'empty', role: 'none', className: 'dsh-fs-noteItem' },
            h('div', { className: 'dsh-fs-note', style: { paddingLeft: childIndent }, role: 'status', onClick: stopNoteClick }, t(hiddenOnlyEmpty ? 'emptyHidden' : 'empty')),
          ));
        }
        if (truncated) {
          notes.push(h('li', { key: 'truncated', role: 'none', className: 'dsh-fs-noteItem' },
            h('div', { className: 'dsh-fs-note', style: { paddingLeft: childIndent }, role: 'status', onClick: stopNoteClick }, t('truncated')),
          ));
        }
        const row = h('div', {
          className: 'dsh-fs-row' + (workspace !== undefined ? ' dsh-fs-workspaceRow' : ''),
          'data-has-running': hasRunning ? 'true' : undefined,
          'data-workspace': workspace !== undefined ? 'true' : undefined,
          style: { paddingLeft: 8 + (depth - 1) * 12 },
        },
          h('span', { className: 'dsh-fs-chevron', 'data-open': expanded ? 'true' : 'false' }, h(ChevronIcon)),
          h(FolderIcon, { open: expanded }),
          h('span', { className: 'dsh-fs-name' }, node.name),
          hasRunning
            ? h('span', {
              className: 'dsh-fs-runningDot dsh-fs-folderRunningDot',
              role: 'img',
              'aria-label': t('runningInFolder'),
              title: t('runningInFolder'),
            })
            : null,
          workspace !== undefined
            ? h('span', {
              className: 'dsh-fs-workspaceBadge',
              role: 'img',
              'aria-label': t('workspace'),
              title: t('workspace'),
            }, h(WorkspaceIcon))
            : null,
          workspaceReady
            ? workspace !== undefined
              ? h('button', {
                type: 'button',
                className: 'dsh-fs-folderAction',
                'aria-label': t('newSessionIn').replace('{name}', node.name),
                title: t('newSession'),
                onClick: (event) => {
                  event.stopPropagation();
                  if (typeof startSessionInWorkspace === 'function') {
                    startSessionInWorkspace(workspace.workspaceId);
                  }
                },
              }, h(PlusIcon))
              : h('button', {
                type: 'button',
                className: 'dsh-fs-folderAction',
                'data-busy': workspaceIsBusy ? 'true' : undefined,
                'aria-label': t('addWorkspaceFor').replace('{name}', node.name),
                'aria-busy': workspaceIsBusy ? true : undefined,
                title: t('addWorkspace'),
                disabled: workspaceIsBusy || typeof createWorkspace !== 'function',
                onClick: (event) => {
                  event.stopPropagation();
                  void addWorkspaceFor(nodeKey, node.path, node.name);
                },
              }, workspaceIsBusy
                ? h('span', { className: 'dsh-fs-spinner', 'aria-hidden': true })
                : h(AddWorkspaceIcon))
            : null,
        );
        const sessionRows = [];
        for (const session of activeView.pinned) {
          sessionRows.push(renderSessionRow(session, depth + 1, false, key));
        }
        if (activeView.pinned.length > 0 && activeView.visible.length > 0) {
          sessionRows.push(h('li', {
            key: 'dsh-fs-pinned-divider:' + key,
            role: 'none',
            className: 'dsh-fs-pinDivider',
            'aria-hidden': 'true',
            style: { paddingLeft: childIndent + 22 },
          }, h('span')));
        }
        for (const session of activeView.visible) {
          sessionRows.push(renderSessionRow(session, depth + 1, false, key));
        }
        const activeMore = renderMoreRow(key, activeView.remaining, depth + 1);
        if (activeMore !== null) sessionRows.push(activeMore);
        const projectToggle = expanded && !showChildren && children.length > 0
          ? renderProjectToggle(key, children.length, depth + 1)
          : null;
        const archivedRow = expanded && archivedSessions.length > 0
          ? renderArchivedGroupRow(archivedKey, archivedSessions, depth + 1, archivedOpen, key, archivedView)
          : null;
        return h('li', {
          key,
          role: 'treeitem',
          className: 'dsh-fs-item',
          'data-path': node.path,
          'aria-expanded': expanded,
          'aria-level': depth,
          'aria-busy': loading ? true : undefined,
          title: node.path,
          tabIndex: key === activeKey ? 0 : -1,
          ref: (element) => {
            if (element === null) rowRefs.current.delete(key);
            else rowRefs.current.set(key, element);
          },
          onFocus: (event) => {
            if (event.target === event.currentTarget) setFocusedKey(key);
          },
          onClick: (event) => {
            event.stopPropagation();
            setFocusedKey(key);
            if (typeof event.currentTarget.focus === 'function') event.currentTarget.focus();
            toggleKey(key);
          },
          onKeyDown: (event) => { handleRowKeyDown(event, key); },
        },
          row,
          expanded && (childrenToRender.length > 0 || sessionRows.length > 0 || notes.length > 0
            || projectToggle !== null || archivedRow !== null)
            ? h('ul', { role: 'group', className: 'dsh-fs-group' },
              childrenToRender.map(childKey => renderNode(childKey, depth + 1)),
              sessionRows,
              notes,
              projectToggle,
              archivedRow,
            )
            : null,
        );
      };

      let body;
      if (model.status === 'ready') {
        body = visibleRows.length === 0
          ? h('div', { className: 'dsh-fs-state', role: 'status' }, t('empty'))
          : h('ul', { role: 'tree', className: 'dsh-fs-tree', 'aria-label': t('treeLabel') }, renderNode(ROOT_KEY, 1));
      } else if (model.status === 'error') {
        body = h('div', { className: 'dsh-fs-state', role: 'alert' },
          h('h2', { className: 'dsh-fs-stateTitle' }, t('pageErrorTitle')),
          h('p', { className: 'dsh-fs-stateBody' }, t('pageErrorBody')),
          model.fatalError !== null ? h('p', { className: 'dsh-fs-stateDetail' }, model.fatalError) : null,
          h('button', { type: 'button', className: 'dsh-fs-button', onClick: retryInitial }, t('retry')),
        );
      } else {
        body = h('div', { className: 'dsh-fs-state', role: 'status' },
          h('span', { className: 'dsh-fs-stateRow' },
            h('span', { className: 'dsh-fs-spinner', 'aria-hidden': true }),
            h('span', null, t('startupLoading')),
          ),
        );
      }

      return h('div', { className: 'dsh-fs-root' },
        h('style', null, STYLE),
        h('div', { className: 'dsh-fs-header' },
          h('span', { className: 'dsh-fs-title' }, t('explorer')),
          h('div', { className: 'dsh-fs-actions' },
            h('button', {
              type: 'button',
              className: 'dsh-fs-iconButton',
              title: customRoot === '' ? t('home') : t('startFolder'),
              'aria-label': customRoot === '' ? t('home') : t('startFolder'),
              disabled: atStart || model.status !== 'ready',
              onClick: goHome,
            }, h(HomeIcon)),
            h('button', {
              type: 'button',
              className: 'dsh-fs-iconButton',
              title: t('parent'),
              'aria-label': t('parent'),
              disabled: model.parentPath === null || model.status !== 'ready',
              onClick: goUp,
            }, h(UpIcon)),
            h('button', {
              type: 'button',
              className: 'dsh-fs-iconButton',
              title: t('refresh'),
              'aria-label': t('refresh'),
              disabled: model.status !== 'ready',
              'data-busy': busy ? 'true' : undefined,
              'aria-busy': busy ? true : undefined,
              onClick: refreshVisible,
            }, h(RefreshIcon)),
            h('button', {
              ref: settingsButtonRef,
              type: 'button',
              className: 'dsh-fs-iconButton',
              title: t('settings'),
              'aria-label': t('settings'),
              'aria-expanded': settingsOpen,
              onClick: () => {
                setRootDraft(settings.rootPath);
                setSettingsOpen(open => !open);
              },
            }, h(SettingsIcon)),
          ),
        ),
        settingsOpen
          ? h('div', { ref: settingsPanelRef, className: 'dsh-fs-settings', role: 'group', 'aria-label': t('settings') },
            h('label', { className: 'dsh-fs-check' },
              h('input', {
                type: 'checkbox',
                checked: settings.showHidden === true,
                disabled: !settingsReady || !settingsWritable,
                onChange: toggleShowHidden,
              }),
              h('span', null, t('showHidden')),
            ),
            h('label', { className: 'dsh-fs-field' },
              h('span', null, t('root')),
              h('input', {
                className: 'dsh-fs-input',
                type: 'text',
                value: rootDraft,
                placeholder: t('home'),
                spellCheck: false,
                autoComplete: 'off',
                disabled: !settingsReady || !settingsWritable,
                onChange: (event) => { setRootDraft(event.target.value); },
                onKeyDown: (event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    applySettings();
                  } else if (event.key === 'Escape') {
                    event.preventDefault();
                    setRootDraft(settings.rootPath);
                    setSettingsOpen(false);
                    focusSettingsButton();
                  }
                },
              }),
            ),
            h('p', { className: 'dsh-fs-hint' }, t('rootHint')),
            h('div', { className: 'dsh-fs-settingsActions' },
              h('button', {
                type: 'button',
                className: 'dsh-fs-button',
                disabled: !settingsReady || !settingsWritable,
                onClick: applySettings,
              }, t('apply')),
            ),
          )
          : null,
        notice !== null
          ? h('div', { className: 'dsh-fs-notice', role: 'alert' },
            h('span', { className: 'dsh-fs-noticeText' },
              notice.text,
              notice.detail === '' ? null : ' ' + notice.detail,
            ),
            h('button', {
              type: 'button',
              className: 'dsh-fs-noticeClose',
              'aria-label': t('dismiss'),
              title: t('dismiss'),
              onClick: () => { setNotice(null); },
            }, '×'),
          )
          : null,
        h('div', {
          ref: bindScrollerRef,
          className: 'dsh-fs-list',
          'data-sidebar-list-area': '',
        }, body),
      );
    }

    /**
     * Client plugin body: register the dictionaries and the explorer occupant
     * that shadows the built-in Workspaces section in the sidebar.
     * @param ctx - the Client plugin context.
     */
    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, dictionaries), 'file-system-tree: dictionaries');
      const listDirectory = (path, signal) => ctx.uiWorkspace.listDirectory(path, signal);
      const openSession = (sessionId) => ctx.uiWorkspace.openSession(sessionId);
      const createWorkspace = (path) => ctx.workspaces.create({ path });
      const startSession = (workspaceId) => ctx.uiWorkspace.startSession(workspaceId);
      const archiveSession = (sessionId) => ctx.uiWorkspace.archiveSession(sessionId);
      const settingsForm = ctx.configForms.get(SETTINGS_NAMESPACE);
      const injected = {
        listDirectory, openSession, createWorkspace, startSession, archiveSession, settingsForm,
      };
      ctx.slots.inject('sidebar.workspaces', () => ctx.slots.register({
        name: 'sidebar.workspaces',
        priority: -1,
        locale: NS,
        inject: () => injected,
      }, ExplorerSection));
    }

    return {
      inject: ['slots', 'locale', 'uiWorkspace', 'workspaces', 'configForms'],
      apply,
    };
  },
});
