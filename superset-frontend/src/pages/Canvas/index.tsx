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
  ComponentProps,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useParams } from 'react-router-dom';
import { t } from '@apache-superset/core/translation';
import { css, styled } from '@apache-superset/core/theme';
import type { ScopeKind } from 'src/core/canvas/types';
import {
  FeatureFlag,
  getClientErrorObject,
  isFeatureEnabled,
  SupersetClient,
} from '@superset-ui/core';
import {
  Button,
  CertifiedBadge,
  DynamicEditableTitle,
  EmptyState,
  Icons,
  Loading,
  Tag,
} from '@superset-ui/core/components';
import type { MenuItem } from '@superset-ui/core/components/Menu';
import { chat, setActiveCanvas, useChat } from 'src/core';
import CrudThemeProvider from 'src/components/CrudThemeProvider';
import { useToasts } from 'src/components/MessageToasts/withToasts';
import injectCustomCss from 'src/dashboard/util/injectCustomCss';
import { useApiV1Resource } from 'src/hooks/apiResources';
import { ResourceStatus } from 'src/hooks/apiResources/apiResources';
import {
  emptyScopeValues,
  EventValues,
  ScopeValues,
} from 'src/features/canvas/CanvasGrid';
import { CanvasMetadata } from 'src/features/canvas/types';
import CanvasShareModal from 'src/features/canvas/CanvasShareModal';
import CanvasCssModal from 'src/features/canvas/CanvasCssModal';
import { CanvasInitialFiltersContext } from 'src/features/canvas/initialFilters';
import { useCanvasDefinition } from 'src/features/canvas/useCanvasDefinition';
import { useDraftToken } from 'src/features/canvas/useDraftToken';
import { registerBuiltinRenderers } from 'src/features/canvas/builtinRenderers';
import { useCanvasId } from 'src/features/canvas/useCanvasId';
import { useCanvasLogger } from 'src/features/canvas/useCanvasLogger';
import {
  Logger,
  LOG_ACTIONS_CANVAS_CHAT_PANEL,
  LOG_ACTIONS_CANVAS_MOUNT,
} from 'src/logger/LogUtils';
import { useCanvasRefresh } from 'src/features/canvas/useCanvasRefresh';
import CanvasBody from 'src/features/canvas/CanvasBody';
import CanvasVersionHistory from 'src/features/canvas/versionHistory/CanvasVersionHistory';
import VersionPreviewBanner from 'src/features/canvas/versionHistory/VersionPreviewBanner';
import { useCanvasVersionHistory } from 'src/features/canvas/versionHistory/useCanvasVersionHistory';

registerBuiltinRenderers();

const CANVAS_FILTERS_PARAM = 'canvas_filters';

function readUrlScopeValues(): ScopeValues {
  const base = emptyScopeValues();
  try {
    const raw = new URLSearchParams(window.location.search).get(
      CANVAS_FILTERS_PARAM,
    );
    if (!raw) return base;
    const parsed = JSON.parse(raw) as Partial<ScopeValues>;
    if (
      parsed &&
      typeof parsed === 'object' &&
      parsed.filter &&
      typeof parsed.filter === 'object'
    ) {
      base.filter = parsed.filter;
    }
    if (
      parsed &&
      typeof parsed === 'object' &&
      parsed.customization &&
      typeof parsed.customization === 'object'
    ) {
      base.customization = parsed.customization;
    }
  } catch {
    // Ignore malformed query params and start with empty filter state.
  }
  return base;
}

function buildFilteredUrl(values: ScopeValues): string {
  const url = new URL(window.location.href);
  const hasFilters = Object.keys(values.filter).length > 0;
  const hasCustomizations = Object.keys(values.customization).length > 0;
  if (hasFilters || hasCustomizations) {
    url.searchParams.set(
      CANVAS_FILTERS_PARAM,
      JSON.stringify({
        ...(hasFilters ? { filter: values.filter } : {}),
        ...(hasCustomizations ? { customization: values.customization } : {}),
      }),
    );
  } else {
    url.searchParams.delete(CANVAS_FILTERS_PARAM);
  }
  return url.toString();
}

const Page = styled.div<{ $fullscreen?: boolean }>`
  ${({ theme, $fullscreen }) => css`
    padding: ${theme.sizeUnit * 6}px;
    display: flex;
    flex-direction: column;
    gap: ${theme.sizeUnit * 4}px;

    &,
    * {
      scrollbar-width: thin;
      scrollbar-color: ${theme.colorBorder} transparent;
    }

    &::-webkit-scrollbar,
    *::-webkit-scrollbar {
      width: 6px;
      height: 6px;
    }

    &::-webkit-scrollbar-track,
    *::-webkit-scrollbar-track {
      background: transparent;
    }

    &::-webkit-scrollbar-thumb,
    *::-webkit-scrollbar-thumb {
      background-color: ${theme.colorFillSecondary};
      border-radius: 999px;
    }

    &::-webkit-scrollbar-thumb:hover,
    *::-webkit-scrollbar-thumb:hover {
      background-color: ${theme.colorTextQuaternary};
    }

    &::-webkit-scrollbar-corner,
    *::-webkit-scrollbar-corner {
      background: transparent;
    }

    ${
      $fullscreen &&
      css`
        position: fixed;
        inset: 0;
        z-index: 1000;
        overflow: auto;
        background-color: ${theme.colorBgLayout};
      `
    }

    @media print {
      padding: 0;

      [data-test='canvas-toolbar'],
      [data-test='canvas-share-button'],
      [data-test='canvas-editing-tag'],
      [data-test='canvas-last-updated'],
      [data-test='canvas-filter-bar-actions'],
      .canvas-widget-controls {
        display: none !important;
      }
    }
  `}
`;

const Header = styled.header`
  ${({ theme }) => css`
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: ${theme.sizeUnit * 2}px;
  `}
`;

const Heading = styled.div`
  ${({ theme }) => css`
    display: flex;
    flex-direction: column;
    gap: ${theme.sizeUnit}px;
    min-width: 0;
  `}
`;

const TitleRow = styled.div`
  ${({ theme }) => css`
    display: flex;
    align-items: center;
    gap: ${theme.sizeUnit * 2}px;

    .ant-tag {
      margin: 0;
    }
  `}
`;

const Title = styled.h1`
  ${({ theme }) => css`
    margin: 0;
    color: ${theme.colorTextHeading};
    font-size: ${theme.fontSizeHeading4}px;
    font-weight: ${theme.fontWeightStrong};
    line-height: ${theme.lineHeightHeading4};
  `}
`;

const LastUpdated = styled.span`
  ${({ theme }) => css`
    color: ${theme.colorTextTertiary};
    font-size: ${theme.fontSizeSM}px;
    white-space: nowrap;
  `}
`;

const Description = styled.p`
  ${({ theme }) => css`
    margin: 0;
    color: ${theme.colorTextSecondary};
  `}
`;

/**
 * Opens the registered chat as a side panel once, when a canvas is shown and a
 * chat is available. Canvas is AI-first: changes come from the chat.
 */
function useOpenChatPanel(canvasId: number) {
  const { chat: registeredChat } = useChat();
  const opened = useRef(false);
  const log = useCanvasLogger(canvasId);
  useEffect(() => {
    if (!registeredChat || opened.current) return;
    opened.current = true;
    chat.setDisplayMode('panel');
    chat.open();
    // Panel open/close is the host's, so it is the one part of the assistant
    // story this repo can observe. What is said in it belongs to the
    // extension.
    log(LOG_ACTIONS_CANVAS_CHAT_PANEL, { open: true, trigger: 'auto' });
  }, [log, registeredChat]);
}

const notFound = (
  <EmptyState
    size="large"
    title={t('This canvas does not exist, or you do not have access to it')}
  />
);

// Interaction values have the same lifetime as the body that publishes them.
// A version preview remounts both, so its first query cannot inherit a hidden
// selection from the previously displayed version. Drafts keep this key.
function CanvasBodyWithValues({
  onSnapshot,
  ...props
}: Omit<ComponentProps<typeof CanvasBody>, 'values' | 'onValueChange'> & {
  onSnapshot?: (values: ScopeValues) => void;
}) {
  const initialValues = useMemo(() => readUrlScopeValues(), []);
  const [values, setValues] = useState<ScopeValues>(initialValues);
  useEffect(() => {
    onSnapshot?.(values);
  }, [onSnapshot, values]);
  const onValueChange = useCallback(
    (kind: ScopeKind, nodeId: string, value: unknown) => {
      setValues(previous => {
        const next = { ...previous[kind] };
        if (value === undefined) delete next[nodeId];
        else next[nodeId] = value;
        return { ...previous, [kind]: next };
      });
    },
    [],
  );
  return (
    <CanvasInitialFiltersContext.Provider value={initialValues}>
      <CanvasBody {...props} values={values} onValueChange={onValueChange} />
    </CanvasInitialFiltersContext.Provider>
  );
}

function CanvasContent({ id }: { id: number }) {
  const metadata = useApiV1Resource<CanvasMetadata>(`/api/v1/canvas/${id}`);
  const draft = useDraftToken();
  // `reload` is how a rejected layout write resyncs (see `useCanvasLayout`).
  const { state, reload } = useCanvasDefinition(id, draft.token);
  // History is of published versions, so a draft doesn't show it.
  const history = useCanvasVersionHistory(
    metadata.result?.uuid,
    !draft.token && isFeatureEnabled(FeatureFlag.VersionHistory),
    id,
  );
  const [historyOpen, setHistoryOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [cssOpen, setCssOpen] = useState(false);
  const [savedCss, setSavedCss] = useState<{ id: number; css: string }>();
  const [fullscreen, setFullscreen] = useState(false);
  const [manualRefresh, setManualRefresh] = useState(0);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date>(
    () => new Date(),
  );
  const [nodeRefreshCounts, setNodeRefreshCounts] = useState<
    Record<string, number>
  >({});
  const valuesRef = useRef<ScopeValues>(emptyScopeValues());
  const { addDangerToast, addSuccessToast } = useToasts();
  // The header's right-hand side, handed to the body so its toolbar lands on
  // the title row. State rather than a ref: the body renders into the node, so
  // it has to re-render once the node exists.
  const [toolbarSlot, setToolbarSlot] = useState<HTMLDivElement | null>(null);
  const [events, setEvents] = useState<EventValues>({});
  const autoRefreshKeys = useCanvasRefresh(
    state.status === 'complete' ? state.result.definition : undefined,
  );
  const autoRefreshTick = useMemo(
    () => Object.values(autoRefreshKeys).reduce((sum, n) => sum + n, 0),
    [autoRefreshKeys],
  );
  useEffect(() => {
    if (state.status === 'complete') {
      setLastRefreshedAt(new Date());
    }
  }, [state.status, manualRefresh, autoRefreshTick]);
  const refreshKeys = useMemo(() => {
    const hasNodeRefreshes = Object.keys(nodeRefreshCounts).length > 0;
    if (manualRefresh === 0 && !hasNodeRefreshes) return autoRefreshKeys;
    const nodeIds =
      state.status === 'complete'
        ? Object.keys(state.result.definition.nodes)
        : [];
    const next: Record<string, number> = { ...autoRefreshKeys };
    nodeIds.forEach(nodeId => {
      const bump = manualRefresh + (nodeRefreshCounts[nodeId] ?? 0);
      if (bump > 0) next[nodeId] = (next[nodeId] ?? 0) + bump;
    });
    return next;
  }, [autoRefreshKeys, manualRefresh, nodeRefreshCounts, state]);

  const refreshNode = useCallback((nodeId: string) => {
    setNodeRefreshCounts(previous => ({
      ...previous,
      [nodeId]: (previous[nodeId] ?? 0) + 1,
    }));
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) setFullscreen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setFullscreen(false);
    };
    document.addEventListener('fullscreenchange', onFullscreenChange);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('fullscreenchange', onFullscreenChange);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const toggleFullscreen = useCallback(() => {
    setFullscreen(previous => {
      const next = !previous;
      if (next) {
        document.documentElement.requestFullscreen?.().catch(() => {});
      } else if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
      return next;
    });
  }, []);

  const copyFilteredLink = useCallback(() => {
    const url = buildFilteredUrl(valuesRef.current);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(url)
        .then(() => addSuccessToast(t('Filtered link copied to clipboard')))
        .catch(() => addDangerToast(t('Could not copy link to clipboard')));
    } else {
      addDangerToast(t('Clipboard is not available in this browser'));
    }
  }, [addDangerToast, addSuccessToast]);

  const handleValuesSnapshot = useCallback((snapshot: ScopeValues) => {
    valuesRef.current = snapshot;
  }, []);

  const onPublish = useCallback(
    (kind: string, nodeId: string, value: unknown) => {
      setEvents(previous => {
        const next = { ...previous[kind] };
        if (value === undefined) delete next[nodeId];
        else next[nodeId] = value;
        return { ...previous, [kind]: next };
      });
    },
    [],
  );

  useOpenChatPanel(id);

  const customCss =
    savedCss?.id === id ? savedCss.css : (metadata.result?.css ?? '');
  useEffect(
    () => (customCss ? injectCustomCss(customCss) : undefined),
    [customCss],
  );

  const [savedDescription, setSavedDescription] = useState<{
    id: number;
    description: string;
  }>();
  const description =
    savedDescription?.id === id
      ? savedDescription.description
      : (metadata.result?.description ?? '');
  const [descriptionInput, setDescriptionInput] = useState(0);
  const saveDescription = useCallback(
    async (next: string) => {
      const trimmed = next.trim();
      if (trimmed === description) return;
      try {
        await SupersetClient.put({
          endpoint: `/api/v1/canvas/${id}`,
          jsonPayload: { description: trimmed },
        });
        setSavedDescription({ id, description: trimmed });
      } catch (response) {
        const { error } = await getClientErrorObject(response);
        addDangerToast(
          t(
            'The canvas description could not be saved: %s',
            error || t('Unknown error'),
          ),
        );
        setDescriptionInput(key => key + 1);
      }
    },
    [addDangerToast, description, id],
  );

  // The metadata resource has no refetch; a rename shows what was saved.
  const [renamed, setRenamed] = useState<{ id: number; title: string }>();
  // Shown while its PUT is in flight; only the latest rename may settle it.
  const [pendingTitle, setPendingTitle] = useState<{
    id: number;
    title: string;
  }>();
  const renameSeq = useRef(0);
  const confirmedSeq = useRef(0);
  const savedTitle =
    renamed?.id === id ? renamed.title : metadata.result?.title;
  const title = pendingTitle?.id === id ? pendingTitle.title : savedTitle;
  // The title input keeps what was typed; remounting it shows the saved title
  // again when a rename is refused or fails.
  const [titleInput, setTitleInput] = useState(0);
  const rename = useCallback(
    async (next: string) => {
      const trimmed = next.trim();
      if (trimmed === title) return;
      if (!trimmed) {
        setTitleInput(key => key + 1);
        return;
      }
      renameSeq.current += 1;
      const seq = renameSeq.current;
      setPendingTitle({ id, title: trimmed });
      try {
        await SupersetClient.put({
          endpoint: `/api/v1/canvas/${id}`,
          jsonPayload: { title: trimmed },
        });
        if (seq > confirmedSeq.current) {
          confirmedSeq.current = seq;
          setRenamed({ id, title: trimmed });
        }
        if (seq === renameSeq.current) setPendingTitle(undefined);
      } catch (response) {
        if (seq !== renameSeq.current) return;
        setPendingTitle(undefined);
        const { error } = await getClientErrorObject(response);
        addDangerToast(
          t('The canvas could not be renamed: %s', error || t('Unknown error')),
        );
        setTitleInput(key => key + 1);
      }
    },
    [addDangerToast, id, title],
  );
  const revision =
    state.status === 'complete' ? state.result.revision : undefined;
  const previewed = history.preview?._version;
  const active =
    title !== undefined &&
    revision !== undefined &&
    state.status === 'complete' &&
    state.canvasId === id &&
    (state.result.canvasId ?? id) === id &&
    metadata.result?.id === id
      ? {
          title,
          revision,
          draftLoaded:
            Boolean(draft.token) &&
            state.draftToken === draft.token &&
            state.refreshFailed !== 'gone',
          draftRefreshFailed: state.refreshFailed === 'failed',
          previewedVersion: previewed && {
            uuid: previewed.version_uuid,
            number: previewed.version_number,
          },
        }
      : undefined;
  const hasActive = active !== undefined;
  useEffect(() => {
    if (!hasActive) setActiveCanvas(undefined);
  }, [hasActive]);
  useEffect(() => () => setActiveCanvas(undefined), [id]);

  // Raised once the canvas is actually on screen -- both the metadata and the
  // definition have arrived -- rather than when the component first renders,
  // so `mount_duration` measures what the user waited for.
  const log = useCanvasLogger(id, { isDraft: Boolean(draft.token) });
  const mounted = useRef(false);
  const nodeCount =
    state.status === 'complete'
      ? Object.keys(state.result.definition.nodes).length
      : undefined;
  useEffect(() => {
    if (mounted.current || nodeCount === undefined || revision === undefined) {
      return;
    }
    mounted.current = true;
    log(LOG_ACTIONS_CANVAS_MOUNT, {
      revision,
      widget_count: nodeCount,
      is_empty: nodeCount === 0,
      is_version_preview: Boolean(history.preview),
      mount_duration: Logger.getTimestamp(),
    });
  }, [log, nodeCount, revision, history.preview]);

  if (draft.token && state.status === 'error') {
    return (
      <EmptyState
        size="large"
        title={t('These changes are no longer available')}
        description={t(
          'They were saved, discarded or expired, or they belong to someone else.',
        )}
        buttonText={t('Show the saved canvas')}
        buttonAction={draft.clear}
      />
    );
  }
  if (metadata.status === ResourceStatus.Error || state.status === 'error') {
    return notFound;
  }
  if (
    metadata.status === ResourceStatus.Loading ||
    state.status === 'loading'
  ) {
    return <Loading />;
  }

  const { preview } = history;
  const shown = preview?.rendered ?? state.result;
  const isEmpty = shown.definition.root.children.length === 0;
  const restore = async (versionUuid: string) => {
    const result = await history.restore(versionUuid);
    await reload();
    return result;
  };
  const certifiedBy = metadata.result?.certified_by;
  const editing =
    Boolean(draft.token) &&
    !(state.draftToken === draft.token && state.refreshFailed === 'gone');
  const menuItems: MenuItem[] = [
    {
      key: 'refresh-all',
      label: (
        <span data-test="canvas-refresh-all-button">{t('Refresh all')}</span>
      ),
      onClick: () => setManualRefresh(count => count + 1),
    },
    {
      key: 'copy-filtered-link',
      label: (
        <span data-test="canvas-copy-link-button">
          {t('Copy filtered link')}
        </span>
      ),
      onClick: copyFilteredLink,
    },
    {
      key: 'fullscreen',
      label: (
        <span data-test="canvas-fullscreen-button">
          {fullscreen ? t('Exit fullscreen') : t('Fullscreen')}
        </span>
      ),
      onClick: toggleFullscreen,
    },
    {
      key: 'print',
      label: (
        <span data-test="canvas-print-button">{t('Print / Save as PDF')}</span>
      ),
      onClick: () => window.print(),
    },
    ...(shown.canEdit
      ? [
          {
            key: 'edit-css',
            label: (
              <span data-test="canvas-edit-css-button">{t('Edit CSS')}</span>
            ),
            onClick: () => setCssOpen(true),
          },
        ]
      : []),
    ...(history.versions
      ? [
          {
            key: 'version-history',
            label: (
              <span data-test="canvas-version-history-button">
                {t('Version history')}
              </span>
            ),
            onClick: () => setHistoryOpen(open => !open),
          },
        ]
      : []),
  ];
  return (
    <CrudThemeProvider theme={metadata.result?.theme}>
      <Page $fullscreen={fullscreen} data-test="canvas-page">
        <Header>
          <Heading>
            <TitleRow>
              <Title>
                {certifiedBy && (
                  <>
                    <CertifiedBadge
                      certifiedBy={certifiedBy}
                      details={
                        metadata.result?.certification_details ?? undefined
                      }
                    />{' '}
                  </>
                )}
                {editing ? (
                  <DynamicEditableTitle
                    key={titleInput}
                    title={title ?? ''}
                    maxLength={500}
                    placeholder={t('Untitled canvas')}
                    label={t('Canvas title')}
                    canEdit
                    onSave={rename}
                  />
                ) : (
                  title
                )}
              </Title>
              {editing && (
                <Tag color="processing" data-test="canvas-editing-tag">
                  {t('Editing')}
                </Tag>
              )}
              {shown.canEdit && (
                <Button
                  buttonStyle="tertiary"
                  buttonSize="small"
                  icon={<Icons.UserOutlined />}
                  onClick={() => setShareOpen(true)}
                  data-test="canvas-share-button"
                >
                  {t('Share')}
                </Button>
              )}
              <LastUpdated data-test="canvas-last-updated">
                {t(
                  'Updated %s',
                  lastRefreshedAt.toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                )}
              </LastUpdated>
            </TitleRow>
            {editing ? (
              <Description data-test="canvas-description-editor">
                <DynamicEditableTitle
                  key={descriptionInput}
                  title={description}
                  maxLength={1000}
                  placeholder={t('Add a description…')}
                  label={t('Canvas description')}
                  canEdit
                  onSave={saveDescription}
                />
              </Description>
            ) : (
              description && <Description>{description}</Description>
            )}
          </Heading>
          <div ref={setToolbarSlot} />
        </Header>
        {shareOpen && (
          <CanvasShareModal
            addDangerToast={addDangerToast}
            addSuccessToast={addSuccessToast}
            canvasId={id}
            canvasTitle={title ?? ''}
            editors={metadata.result?.editors}
            viewers={metadata.result?.viewers}
            onHide={() => setShareOpen(false)}
            show
          />
        )}
        {cssOpen && (
          <CanvasCssModal
            canvasId={id}
            initialCss={customCss}
            show
            onSaved={nextCss => setSavedCss({ id, css: nextCss })}
            onHide={() => setCssOpen(false)}
            addSuccessToast={addSuccessToast}
            addDangerToast={addDangerToast}
          />
        )}
        {preview && (
          <VersionPreviewBanner
            version={preview._version}
            onRestore={restore}
            onClose={history.showCurrent}
          />
        )}
        <CanvasBodyWithValues
          key={`${id}:${preview?._version.version_uuid ?? 'current'}`}
          onSnapshot={handleValuesSnapshot}
          canvasId={id}
          result={shown}
          reload={reload}
          events={events}
          onPublish={onPublish}
          refreshKeys={refreshKeys}
          onRefreshNode={refreshNode}
          draftToken={draft.token}
          draftGone={
            Boolean(draft.token) &&
            state.draftToken === draft.token &&
            state.refreshFailed === 'gone'
          }
          onDraftOpened={draft.open}
          onDraftClosed={draft.clear}
          isEmpty={isEmpty}
          toolbarSlot={toolbarSlot}
          menuItems={menuItems}
          versionUuid={preview?._version.version_uuid}
          active={active}
        />
        <CanvasVersionHistory
          open={historyOpen}
          onClose={() => setHistoryOpen(false)}
          history={history}
        />
      </Page>
    </CrudThemeProvider>
  );
}

export default function CanvasPage() {
  const { idOrSlug } = useParams<{ idOrSlug: string }>();
  const canvasId = useCanvasId(idOrSlug);
  if (canvasId.status === 'error') return notFound;
  if (canvasId.status === 'loading') return <Loading />;
  // Keyed: another canvas is another thing. Without this the SPA reuses the
  // instance, so per-canvas state and refs -- filter values, the chosen
  // version, whether the mount event has fired -- survive the move and the
  // first render of the new canvas sees the old one's definition.
  return <CanvasContent key={canvasId.id} id={canvasId.id} />;
}
