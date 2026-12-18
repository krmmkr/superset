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
import { useEffect, useState } from 'react';
import { t } from '@apache-superset/core/translation';
import { css, styled } from '@apache-superset/core/theme';
import { getClientErrorObject, SupersetClient } from '@superset-ui/core';
import { Input, Modal, Select, Typography } from '@superset-ui/core/components';
import { DRAFT_TOKEN_HEADER } from './useCanvasDefinition';

type WidgetKind =
  | 'chart'
  | 'markdown'
  | 'callout'
  | 'link-bar'
  | 'filter.time_range'
  | 'filter.time_grain';

interface SavedChartOption {
  id: number;
  slice_name: string;
}

export interface AddWidgetModalProps {
  show: boolean;
  draftToken: string;
  revision: number;
  onAdded: () => void;
  onHide: () => void;
  addSuccessToast: (msg: string) => void;
  addDangerToast: (msg: string) => void;
}

const Stack = styled.div`
  ${({ theme }) => css`
    display: flex;
    flex-direction: column;
    gap: ${theme.sizeUnit * 3}px;
  `}
`;

const Field = styled.div`
  ${({ theme }) => css`
    display: flex;
    flex-direction: column;
    gap: ${theme.sizeUnit}px;
  `}
`;

const WIDGET_OPTIONS: { value: WidgetKind; label: () => string }[] = [
  { value: 'chart', label: () => t('Saved Chart') },
  { value: 'markdown', label: () => t('Markdown') },
  { value: 'callout', label: () => t('Callout Banner') },
  { value: 'link-bar', label: () => t('Link Bar') },
  { value: 'filter.time_range', label: () => t('Time Range Filter (Global)') },
  { value: 'filter.time_grain', label: () => t('Time Grain Switcher') },
];

/**
 * Allows editors to add widgets directly to a Canvas draft from the UI
 * without needing an AI assistant.
 */
export default function AddWidgetModal({
  show,
  draftToken,
  revision,
  onAdded,
  onHide,
  addSuccessToast,
  addDangerToast,
}: AddWidgetModalProps) {
  const [kind, setKind] = useState<WidgetKind>('chart');
  const [name, setName] = useState('');
  const [charts, setCharts] = useState<SavedChartOption[]>([]);
  const [chartId, setChartId] = useState<number>();
  const [content, setContent] = useState('');
  const [calloutVariant, setCalloutVariant] = useState<
    'info' | 'success' | 'warning' | 'error' | 'neutral'
  >('info');
  const [linkLabel, setLinkLabel] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!show || kind !== 'chart' || charts.length > 0) return undefined;
    let cancelled = false;
    SupersetClient.get({
      endpoint:
        '/api/v1/chart/?q=(columns:!(id,slice_name),page_size:200,order_column:changed_on_delta_humanized,order_direction:desc)',
    })
      .then(({ json }) => {
        if (!cancelled && Array.isArray(json?.result)) {
          setCharts(json.result as SavedChartOption[]);
        }
      })
      .catch(() => {
        // Handled cleanly if user has no charts or request fails.
      });
    return () => {
      cancelled = true;
    };
  }, [show, kind, charts.length]);

  const reset = () => {
    setName('');
    setChartId(undefined);
    setContent('');
    setLinkLabel('');
    setLinkUrl('');
  };

  const buildOp = (): Record<string, unknown> | null => {
    if (kind === 'chart') {
      if (!chartId) return null;
      const chosen = charts.find(item => item.id === chartId);
      return {
        op: 'add',
        widgetType: 'chart',
        name: name.trim() || chosen?.slice_name || `Chart ${chartId}`,
        props: { chartId },
        parent: 'root',
      };
    }
    if (kind === 'markdown') {
      return {
        op: 'add',
        widgetType: 'markdown',
        name: name.trim() || t('Notes'),
        props: { content: content || t('## Section heading') },
        parent: 'root',
      };
    }
    if (kind === 'callout') {
      return {
        op: 'add',
        widgetType: 'callout',
        name: name.trim() || t('Callout'),
        props: {
          title: name.trim() || t('Note'),
          content: content || t('Add key takeaways here.'),
          variant: calloutVariant,
        },
        parent: 'root',
      };
    }
    if (kind === 'link-bar') {
      if (!linkLabel.trim() || !linkUrl.trim()) return null;
      return {
        op: 'add',
        widgetType: 'link-bar',
        name: name.trim() || t('Links'),
        props: {
          items: [{ label: linkLabel.trim(), url: linkUrl.trim() }],
          align: 'left',
        },
        parent: 'root',
      };
    }
    if (kind === 'filter.time_range') {
      return {
        op: 'add',
        widgetType: 'filter.time_range',
        name: name.trim() || t('Time range'),
        props: {},
        parent: 'root',
      };
    }
    return {
      op: 'add',
      widgetType: 'filter.time_grain',
      name: name.trim() || t('Time grain'),
      props: {},
      parent: 'root',
    };
  };

  const op = buildOp();

  const handleAdd = async () => {
    if (!op) return;
    setSubmitting(true);
    try {
      await SupersetClient.request({
        endpoint: '/api/v1/canvas/draft',
        method: 'PATCH',
        headers: { [DRAFT_TOKEN_HEADER]: draftToken },
        jsonPayload: { revision, ops: [op] },
      });
      addSuccessToast(t('Widget added to draft'));
      reset();
      onAdded();
      onHide();
    } catch (response) {
      const { error } = await getClientErrorObject(response);
      addDangerToast(
        t('Could not add widget: %s', error || t('Unknown error')),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      show={show}
      onHide={onHide}
      title={t('Add widget')}
      primaryButtonName={t('Add')}
      primaryButtonLoading={submitting}
      disablePrimaryButton={!op}
      onHandledPrimaryAction={handleAdd}
      width={520}
    >
      <Stack data-test="canvas-add-widget-modal">
        <Field>
          <Typography.Text strong>{t('Widget type')}</Typography.Text>
          <Select
            ariaLabel={t('Widget type')}
            value={kind}
            options={WIDGET_OPTIONS.map(opt => ({
              value: opt.value,
              label: opt.label(),
            }))}
            onChange={value => setKind(value as WidgetKind)}
          />
        </Field>

        <Field>
          <Typography.Text strong>{t('Title (optional)')}</Typography.Text>
          <Input
            value={name}
            onChange={event => setName(event.target.value)}
            placeholder={t('Widget title')}
          />
        </Field>

        {kind === 'chart' && (
          <Field>
            <Typography.Text strong>{t('Chart')}</Typography.Text>
            <Select
              ariaLabel={t('Chart')}
              showSearch
              placeholder={t('Select a saved chart')}
              value={chartId}
              options={charts.map(item => ({
                value: item.id,
                label: item.slice_name,
              }))}
              onChange={value =>
                setChartId(typeof value === 'number' ? value : undefined)
              }
            />
          </Field>
        )}

        {(kind === 'markdown' || kind === 'callout') && (
          <Field>
            <Typography.Text strong>{t('Content')}</Typography.Text>
            <Input.TextArea
              rows={5}
              value={content}
              onChange={event => setContent(event.target.value)}
              placeholder={
                kind === 'markdown'
                  ? t('Write Markdown content…')
                  : t('Write callout message…')
              }
            />
          </Field>
        )}

        {kind === 'callout' && (
          <Field>
            <Typography.Text strong>{t('Variant')}</Typography.Text>
            <Select
              ariaLabel={t('Variant')}
              value={calloutVariant}
              options={[
                { value: 'info', label: t('Info') },
                { value: 'success', label: t('Success') },
                { value: 'warning', label: t('Warning') },
                { value: 'error', label: t('Error') },
                { value: 'neutral', label: t('Neutral') },
              ]}
              onChange={value =>
                setCalloutVariant(
                  value as 'info' | 'success' | 'warning' | 'error' | 'neutral',
                )
              }
            />
          </Field>
        )}

        {kind === 'link-bar' && (
          <>
            <Field>
              <Typography.Text strong>{t('Button label')}</Typography.Text>
              <Input
                value={linkLabel}
                onChange={event => setLinkLabel(event.target.value)}
                placeholder={t('e.g. Sales Dashboard')}
              />
            </Field>
            <Field>
              <Typography.Text strong>{t('URL')}</Typography.Text>
              <Input
                value={linkUrl}
                onChange={event => setLinkUrl(event.target.value)}
                placeholder={t('e.g. /superset/dashboard/1/')}
              />
            </Field>
          </>
        )}
      </Stack>
    </Modal>
  );
}
