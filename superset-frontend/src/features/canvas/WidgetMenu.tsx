/**
 * Licensed to the Apache Software Foundation (ASF) under one
 * or more contributor license agreements.  See the NOTICE file
 * distributed with this work for additional information
 * regarding copyright ownership.  The ASF licenses this file
 * to you under the Apache License, Version 2.0 (the
 * "License"); you may not use this file except in compliance
 * with the License.  You may obtain a copy of the License at
 *
 *   http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing,
 * software distributed under the License is distributed on an
 * "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
 * KIND, either express or implied.  See the License for the
 * specific language governing permissions and limitations
 * under the License.
 */
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import type { canvas as canvasApi } from '@apache-superset/core';
import { t } from '@apache-superset/core/translation';
import { css, useTheme } from '@apache-superset/core/theme';
import { logging } from '@apache-superset/core/utils';
import {
  Button,
  Modal,
  ModalTrigger,
  NoAnimationDropdown,
} from '@superset-ui/core/components';
import type { ModalTriggerRef } from '@superset-ui/core/components/ModalTrigger';
import { Icons } from '@superset-ui/core/components/Icons';
import { Menu, MenuItem } from '@superset-ui/core/components/Menu';
import type { SupportedLanguage } from '@superset-ui/core/components/CodeSyntaxHighlighter';
import SemanticRequestView from 'src/explore/components/controls/SemanticRequestView';
import ViewQuery from 'src/explore/components/controls/ViewQuery';
import { commands, useCommands, useMenu } from 'src/core';
import { WIDGET_MENU_LOCATION } from 'src/core/canvas';
import { CanvasWidgetChromeContext } from './widgetChrome';

/** The query and actions a data widget reports to its menu. */
export interface WidgetQuery {
  query?: string;
  language?: string;
  /**
   * The widget's source: a dataset's `<id>__table`, for opening the query in
   * SQL Lab, or a semantic view's `<id>__semantic_view`.
   */
  datasource?: string;
  /** Loaded rows for client-side CSV download. */
  rows?: Record<string, unknown>[];
  /** Explore URL for saved `chart` widgets. */
  exploreUrl?: string;
}

/**
 * Where a widget's renderer reports its query, so the menu the canvas draws
 * for the widget can offer "View query". Null when nothing hosts a menu.
 */
export const WidgetQueryContext = createContext<
  ((query: WidgetQuery | undefined) => void) | null
>(null);

const LANGUAGES: SupportedLanguage[] = ['sql', 'htmlbars', 'markdown', 'json'];
const VIEW_QUERY = 'view_query';
const EXPAND_WIDGET = 'expand_widget';
const DOWNLOAD_CSV = 'download_csv';
const DOWNLOAD_PNG = 'download_png';
const REFRESH_WIDGET = 'refresh_widget';
const OPEN_EXPLORE = 'open_explore';
const GROUPS = ['primary', 'secondary', 'context'] as const;
const NO_KEYS: readonly string[] = Object.freeze([]);

function downloadRowsCsv(rows: Record<string, unknown>[], filename: string) {
  if (rows.length === 0) return;
  const cols = Array.from(
    rows.reduce((set, row) => {
      Object.keys(row).forEach(k => set.add(k));
      return set;
    }, new Set<string>()),
  );
  const escape = (value: unknown): string => {
    const str = value === null || value === undefined ? '' : String(value);
    return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const csv = [
    cols.map(escape).join(','),
    ...rows.map(row => cols.map(col => escape(row[col])).join(',')),
  ].join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${filename.replace(/[^a-z0-9-_]+/gi, '_') || 'widget'}.csv`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

interface ExtensionItem {
  key: string;
  command: string;
  title: string;
}

/**
 * The items extensions registered for `widgetType`, in menu order: those with
 * a `when` only while the widget holds that key among `contextKeys`.
 */
export function useExtensionItems(
  widgetType?: string,
  contextKeys: readonly string[] = NO_KEYS,
): ExtensionItem[][] {
  const menu = useMenu(WIDGET_MENU_LOCATION);
  const registered = useCommands();
  return useMemo(
    () =>
      widgetType === undefined
        ? []
        : GROUPS.map(group =>
            (menu?.[group] ?? []).flatMap((item, index) => {
              if (item.view !== widgetType && item.view !== '*') return [];
              if (item.when !== undefined && !contextKeys.includes(item.when)) {
                return [];
              }
              const command = registered.find(({ id }) => id === item.command);
              // An item whose command isn't registered has nothing to run.
              return command
                ? [
                    {
                      key: `${group}:${index}:${item.command}`,
                      command: item.command,
                      title: command.title,
                    },
                  ]
                : [];
            }),
          ).filter(group => group.length > 0),
    [menu, registered, widgetType, contextKeys],
  );
}

type MenuContexts = Readonly<
  Record<string, { widgetType: string; keys: readonly string[] }>
>;

const sameKeys = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((key, index) => key === b[index]);

/**
 * The context keys each widget's renderer set with `setMenuContext`, by
 * placement: each kept with the widget type it was set for, and dropped once
 * the placement leaves the canvas or changes type, so that a placement id
 * reused later starts with none.
 */
export function useMenuContexts(
  widgetTypes: Readonly<Record<string, string | undefined>>,
) {
  const [contexts, setContexts] = useState<MenuContexts>({});
  const setters = useRef(
    new Map<
      string,
      { widgetType: string; setter: (keys: readonly string[]) => void }
    >(),
  );
  useEffect(() => {
    setters.current.forEach(({ widgetType }, nodeId) => {
      if (widgetTypes[nodeId] !== widgetType) setters.current.delete(nodeId);
    });
    setContexts(previous => {
      const kept = Object.entries(previous).filter(
        ([nodeId, { widgetType }]) => widgetTypes[nodeId] === widgetType,
      );
      return kept.length === Object.keys(previous).length
        ? previous
        : Object.fromEntries(kept);
    });
  }, [widgetTypes]);
  const setterOf = useCallback((nodeId: string, widgetType: string) => {
    const held = setters.current.get(nodeId);
    if (held?.widgetType === widgetType) return held.setter;
    const setter = (keys: readonly string[]) =>
      setContexts(previous => {
        const current = previous[nodeId];
        // Clearing never claims the id: a renderer of the type that took the
        // placement over may already have set its keys.
        if (
          current?.widgetType === widgetType
            ? sameKeys(current.keys, keys)
            : keys.length === 0
        ) {
          return previous;
        }
        return {
          ...previous,
          [nodeId]: { widgetType, keys: Object.freeze([...keys]) },
        };
      });
    setters.current.set(nodeId, { widgetType, setter });
    return setter;
  }, []);
  const keysOf = useCallback(
    (nodeId: string, widgetType: string) => {
      const current = contexts[nodeId];
      return current?.widgetType === widgetType ? current.keys : NO_KEYS;
    },
    [contexts],
  );
  return { keysOf, setterOf };
}

/**
 * Wraps a widget's renderer so the context keys it set leave with it: a
 * renderer that is unmounted, by an error boundary say, sets none itself.
 */
export function MenuContextScope({
  setMenuContext,
  children,
}: {
  setMenuContext: (keys: readonly string[]) => void;
  children: ReactNode;
}) {
  useEffect(() => () => setMenuContext([]), [setMenuContext]);
  return <>{children}</>;
}

export interface WidgetMenuProps {
  query?: WidgetQuery;
  title?: string;
  onExpand?: () => void;
  onRefresh?: () => void;
  onDownloadPng?: () => void;
  /** Extension items, a group per array; see `useExtensionItems`. */
  groups?: ExtensionItem[][];
  /** Runs an extension item's command. */
  onCommand?: (command: string) => void;
}

/**
 * A widget's menu: "View query" when the widget has a query, then built-in
 * actions (Expand, Download CSV, Download PNG, Open in Explore, Refresh) and
 * what extensions registered for its type.
 */
export function WidgetMenu({
  query,
  title,
  onExpand,
  onRefresh,
  onDownloadPng,
  groups = [],
  onCommand,
}: WidgetMenuProps) {
  const theme = useTheme();
  const chrome = useContext(CanvasWidgetChromeContext);
  const [open, setOpen] = useState(false);
  const queryModal = useRef<ModalTriggerRef['current']>(null);

  const items: MenuItem[] = [];
  if (onExpand) {
    items.push({
      key: EXPAND_WIDGET,
      label: <span data-test="expand-widget-menu-item">{t('Expand')}</span>,
    });
  }
  if (onRefresh) {
    items.push({
      key: REFRESH_WIDGET,
      label: <span data-test="refresh-widget-menu-item">{t('Refresh')}</span>,
    });
  }
  if (query?.rows && query.rows.length > 0) {
    items.push({
      key: DOWNLOAD_CSV,
      label: (
        <span data-test="download-csv-menu-item">{t('Download CSV')}</span>
      ),
    });
  }
  if (onDownloadPng) {
    items.push({
      key: DOWNLOAD_PNG,
      label: (
        <span data-test="download-png-menu-item">{t('Download PNG')}</span>
      ),
    });
  }
  if (query?.exploreUrl) {
    items.push({
      key: OPEN_EXPLORE,
      label: (
        <span data-test="open-explore-menu-item">{t('Open in Explore')}</span>
      ),
    });
  }
  if (query?.query) {
    const querySql = query.query;
    items.push({
      key: VIEW_QUERY,
      label: (
        <ModalTrigger
          ref={queryModal}
          triggerNode={
            <div data-test="view-query-menu-item">{t('View query')}</div>
          }
          modalTitle={t('View query')}
          modalBody={
            // A semantic view's provider request is shown as sent: ViewQuery
            // reads the id as a dataset's to format the SQL in its dialect.
            query.datasource?.endsWith('__semantic_view') ? (
              <SemanticRequestView requestText={querySql} />
            ) : (
              <ViewQuery
                sql={querySql}
                datasource={query.datasource ?? ''}
                language={
                  LANGUAGES.find(supported => supported === query.language) ??
                  'sql'
                }
              />
            )
          }
          draggable
          resizable
          responsive
        />
      ),
    });
  }
  groups.forEach(group => {
    if (items.length > 0) {
      items.push({ type: 'divider', key: `divider:${group[0].key}` });
    }
    group.forEach(item =>
      items.push({
        key: item.key,
        label: <span data-test="canvas-widget-menu-item">{item.title}</span>,
      }),
    );
  });
  if (items.length === 0) return null;
  const commandOf = new Map(
    groups.flat().map(item => [item.key, item.command] as const),
  );

  const controls = (
    <NoAnimationDropdown
      popupRender={() => (
        <Menu
          selectable={false}
          items={items}
          onClick={({ key, domEvent }) => {
            if (key === VIEW_QUERY && !queryModal.current?.showModal) {
              queryModal.current?.open(domEvent);
            } else if (key === EXPAND_WIDGET) {
              onExpand?.();
            } else if (key === REFRESH_WIDGET) {
              onRefresh?.();
            } else if (key === DOWNLOAD_CSV && query?.rows) {
              downloadRowsCsv(query.rows, title || 'canvas_widget');
            } else if (key === DOWNLOAD_PNG) {
              onDownloadPng?.();
            } else if (key === OPEN_EXPLORE && query?.exploreUrl) {
              window.open(query.exploreUrl, '_blank', 'noopener,noreferrer');
            }
            const command = commandOf.get(String(key));
            if (command) onCommand?.(command);
            setOpen(false);
          }}
        />
      )}
      trigger={['click']}
      placement="bottomRight"
      open={open}
      onOpenChange={setOpen}
    >
      <Button
        className="canvas-widget-controls"
        buttonStyle="link"
        aria-label={t('More Options')}
        aria-haspopup="true"
        css={css`
          width: ${theme.sizeUnit * 8}px;
          height: ${theme.sizeUnit * 8}px;
          padding: 0;
        `}
      >
        <Icons.EllipsisOutlined
          iconSize="xl"
          css={css`
            transform: rotate(90deg);
          `}
        />
      </Button>
    </NoAnimationDropdown>
  );
  return chrome ? createPortal(controls, chrome) : controls;
}

export interface HostedWidgetMenuProps {
  /** The widget, as its menu's commands receive it. */
  widget: canvasApi.WidgetRef;
  widgetType: string;
  /** Containers get no menu; the widgets in them have their own. */
  container: boolean;
  title?: string;
  onRefresh?: () => void;
  /** The context keys the widget's renderer set, which items' `when` name. */
  contextKeys?: readonly string[];
  children: ReactNode;
}

/**
 * The menu the canvas draws for every widget it places: what the renderer
 * reports through `WidgetQueryContext`, built-in actions, and the extensions'
 * items for the widget's type that apply to it.
 */
export function HostedWidgetMenu({
  widget,
  widgetType,
  container,
  title,
  onRefresh,
  contextKeys,
  children,
}: HostedWidgetMenuProps) {
  const theme = useTheme();
  const [query, setQuery] = useState<WidgetQuery>();
  const [expanded, setExpanded] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  const expandable =
    !container &&
    !widgetType.startsWith('filter.') &&
    widgetType !== 'link-bar';
  const groups = useExtensionItems(
    container ? undefined : widgetType,
    contextKeys,
  );
  const run = (command: string) => {
    commands.executeCommand(command, widget).catch((error: unknown) => {
      logging.error(`Canvas widget menu command "${command}" failed`, error);
    });
  };
  const downloadPng = useCallback(async () => {
    const target =
      contentRef.current?.closest<HTMLElement>(
        '[data-test="canvas-widget-card"]',
      ) ?? contentRef.current;
    if (!target) return;
    try {
      const domToImage = (await import('dom-to-image-more')).default;
      const dataUrl = await domToImage.toPng(target, {
        bgcolor: theme.colorBgContainer,
        filter: (node: Node) =>
          !(
            node instanceof HTMLElement &&
            node.classList.contains('canvas-widget-controls')
          ),
      });
      const anchor = document.createElement('a');
      anchor.href = dataUrl;
      anchor.download = `${(title || 'canvas_widget').replace(/[^a-z0-9-_]+/gi, '_')}.png`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
    } catch (error) {
      logging.error('Canvas widget PNG download failed', error);
    }
  }, [theme.colorBgContainer, title]);
  return (
    <WidgetQueryContext.Provider value={setQuery}>
      {expanded ? null : (
        <div ref={contentRef} style={{ height: '100%', width: '100%' }}>
          {children}
        </div>
      )}
      <WidgetMenu
        query={query}
        title={title}
        onExpand={expandable ? () => setExpanded(true) : undefined}
        onRefresh={expandable ? onRefresh : undefined}
        onDownloadPng={expandable ? downloadPng : undefined}
        groups={groups}
        onCommand={run}
      />
      {expanded && (
        <Modal
          show
          onHide={() => setExpanded(false)}
          title={title || t('Widget')}
          hideFooter
          width="92vw"
        >
          <div style={{ height: '78vh' }}>{children}</div>
        </Modal>
      )}
    </WidgetQueryContext.Provider>
  );
}
