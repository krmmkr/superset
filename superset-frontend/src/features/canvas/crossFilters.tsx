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
import { createContext } from 'react';
import {
  type DataMask,
  type QueryObjectFilterClause,
} from '@superset-ui/core';
import { t } from '@apache-superset/core/translation';
import { css, styled } from '@apache-superset/core/theme';
import { Button, Icons, Tag } from '@superset-ui/core/components';
import type { SelectFilterValue } from './echarts/chartData';

const NO_CROSS_FILTERS: Readonly<Record<string, unknown>> = Object.freeze({});

/**
 * Active cross-filter values keyed by source nodeId. Widgets read this to
 * reset their local highlight state when a cross-filter is cleared from the
 * active cross-filter bar.
 */
export const CanvasCrossFilterContext =
  createContext<Readonly<Record<string, unknown>>>(NO_CROSS_FILTERS);

const columnNameOf = (col: QueryObjectFilterClause['col']): string => {
  if (typeof col === 'string') return col;
  if (col && typeof col === 'object') {
    return col.label || col.sqlExpression || '';
  }
  return '';
};

const valuesOf = (clause: QueryObjectFilterClause): string[] => {
  if (!('val' in clause) || clause.val === undefined || clause.val === null) {
    return [];
  }
  if (Array.isArray(clause.val)) {
    return clause.val
      .filter(v => v !== undefined && v !== null)
      .map(v => String(v));
  }
  return [String(clause.val)];
};

/**
 * Converts a chart plugin's `DataMask` (from `SuperChart`'s `setDataMask`)
 * into Canvas's `SelectFilterValue` format for a given dataset.
 */
export function dataMaskToCrossFilter(
  dataMask: DataMask,
  datasetId: number,
): SelectFilterValue | SelectFilterValue[] | undefined {
  const clauses = dataMask.extraFormData?.filters;
  if (!Array.isArray(clauses) || clauses.length === 0 || datasetId <= 0) {
    return undefined;
  }
  const converted: SelectFilterValue[] = [];
  clauses.forEach(clause => {
    if (clause.op !== 'IN' && clause.op !== '==') return;
    const column = columnNameOf(clause.col);
    const values = valuesOf(clause);
    if (column && values.length > 0) {
      converted.push({ datasetId, column, values });
    }
  });
  if (converted.length === 0) return undefined;
  return converted.length === 1 ? converted[0] : converted;
}

const Bar = styled.div`
  ${({ theme }) => css`
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: ${theme.sizeUnit * 2}px;
    padding: ${theme.sizeUnit * 2}px ${theme.sizeUnit * 3}px;
    background-color: ${theme.colorFillQuaternary};
    border: ${theme.lineWidth}px ${theme.lineType} ${theme.colorBorderSecondary};
    border-radius: ${theme.borderRadius}px;
  `}
`;

const BarLabel = styled.span`
  ${({ theme }) => css`
    display: inline-flex;
    align-items: center;
    gap: ${theme.sizeUnit}px;
    color: ${theme.colorTextSecondary};
    font-size: ${theme.fontSizeSM}px;
    font-weight: ${theme.fontWeightStrong};
  `}
`;

const formatCrossFilterValue = (value: unknown): string => {
  const items = Array.isArray(value) ? value : [value];
  const parts = items
    .map(item => {
      if (!item || typeof item !== 'object') return '';
      const { column, values } = item as Partial<SelectFilterValue>;
      if (!column || !Array.isArray(values) || values.length === 0) return '';
      return `${column}: ${values.join(', ')}`;
    })
    .filter(Boolean);
  return parts.join(' · ');
};

export interface CanvasCrossFilterBarProps {
  values: Readonly<Record<string, unknown>>;
  titles?: Readonly<Record<string, string>>;
  onClear: (nodeId: string) => void;
  onClearAll: () => void;
}

/**
 * Displays active cross-filters as closable tags so users can see which
 * charts are filtering the canvas and clear one or all cross-filters.
 */
export function CanvasCrossFilterBar({
  values,
  titles,
  onClear,
  onClearAll,
}: CanvasCrossFilterBarProps) {
  const entries = Object.entries(values)
    .map(([nodeId, value]) => ({
      nodeId,
      summary: formatCrossFilterValue(value),
      title: titles?.[nodeId],
    }))
    .filter(entry => entry.summary !== '');

  if (entries.length === 0) return null;

  return (
    <Bar data-test="canvas-cross-filter-bar">
      <BarLabel>
        <Icons.FilterOutlined iconSize="s" />
        {t('Cross-filters')}
      </BarLabel>
      {entries.map(({ nodeId, title, summary }) => (
        <Tag
          key={nodeId}
          closable
          onClose={event => {
            event.preventDefault();
            onClear(nodeId);
          }}
          data-test={`canvas-cross-filter-tag-${nodeId}`}
        >
          {title ? `${title} — ${summary}` : summary}
        </Tag>
      ))}
      {entries.length > 1 && (
        <Button
          buttonStyle="link"
          buttonSize="small"
          onClick={onClearAll}
          data-test="canvas-cross-filter-clear-all"
        >
          {t('Clear all')}
        </Button>
      )}
    </Bar>
  );
}
