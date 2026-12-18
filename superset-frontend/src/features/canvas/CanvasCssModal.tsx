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
import injectCustomCss from 'src/dashboard/util/injectCustomCss';

interface CssTemplate {
  id: number;
  template_name: string;
  css: string;
}

export interface CanvasCssModalProps {
  canvasId: number;
  initialCss: string;
  show: boolean;
  onSaved: (nextCss: string) => void;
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

const CodeArea = styled(Input.TextArea)`
  ${({ theme }) => css`
    font-family: ${theme.fontFamilyCode};
    font-size: ${theme.fontSizeSM}px;
  `}
`;

/**
 * Modal for editing a canvas's custom CSS with live preview and optional
 * loading from saved Superset CSS templates.
 */
export default function CanvasCssModal({
  canvasId,
  initialCss,
  show,
  onSaved,
  onHide,
  addSuccessToast,
  addDangerToast,
}: CanvasCssModalProps) {
  const [value, setValue] = useState(initialCss);
  const [saving, setSaving] = useState(false);
  const [templates, setTemplates] = useState<CssTemplate[]>([]);

  useEffect(() => {
    if (!show) return undefined;
    setValue(initialCss);
    let cancelled = false;
    SupersetClient.get({
      endpoint: '/api/v1/css_template/?q=(page_size:100)',
    })
      .then(({ json }) => {
        if (!cancelled && Array.isArray(json?.result)) {
          setTemplates(json.result as CssTemplate[]);
        }
      })
      .catch(() => {
        // Optional templates list; editing still works without it.
      });
    return () => {
      cancelled = true;
    };
  }, [show, initialCss]);

  useEffect(() => {
    if (!show) return undefined;
    return injectCustomCss(value);
  }, [show, value]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await SupersetClient.put({
        endpoint: `/api/v1/canvas/${canvasId}`,
        jsonPayload: { css: value },
      });
      onSaved(value);
      addSuccessToast(t('Canvas CSS saved'));
      onHide();
    } catch (response) {
      const { error } = await getClientErrorObject(response);
      addDangerToast(
        t('Could not save canvas CSS: %s', error || t('Unknown error')),
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      show={show}
      onHide={onHide}
      title={t('Edit CSS')}
      primaryButtonName={t('Save')}
      primaryButtonLoading={saving}
      onHandledPrimaryAction={handleSave}
      width={680}
    >
      <Stack data-test="canvas-css-modal">
        {templates.length > 0 && (
          <div>
            <Typography.Text type="secondary">
              {t('Load a CSS template')}
            </Typography.Text>
            <Select
              ariaLabel={t('Load a CSS template')}
              allowClear
              placeholder={t('Select a CSS template')}
              options={templates.map(tpl => ({
                label: tpl.template_name,
                value: tpl.id,
              }))}
              onChange={selected => {
                const tpl = templates.find(item => item.id === selected);
                if (tpl) setValue(tpl.css || '');
              }}
            />
          </div>
        )}
        <div>
          <Typography.Text type="secondary">
            {t('Live CSS editor')}
          </Typography.Text>
          <CodeArea
            rows={14}
            value={value}
            onChange={event => setValue(event.target.value)}
            placeholder={t(
              '/* Example: [data-test="canvas-widget-card"] { border-radius: 12px; } */',
            )}
            data-test="canvas-css-textarea"
          />
        </div>
      </Stack>
    </Modal>
  );
}
