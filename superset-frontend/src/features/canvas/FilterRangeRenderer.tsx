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
import { useContext, useEffect, useState } from 'react';
import type { CanvasRendererProps } from 'src/core/canvas/types';
import { t } from '@apache-superset/core/translation';
import { css, styled } from '@apache-superset/core/theme';
import { InputNumber } from '@superset-ui/core/components';
import {
  filterSourceOf,
  type DataSource,
  type RangeFilterValue,
} from './echarts/chartData';
import FilterField, { filterLabel } from './FilterField';
import { useFilterPublisher } from './filterBar';
import { CanvasInitialFiltersContext } from './initialFilters';

const Row = styled.div`
  ${({ theme }) => css`
    display: flex;
    align-items: center;
    gap: ${theme.sizeUnit}px;
    min-width: 0;

    .ant-input-number {
      flex: 1;
      min-width: 0;
    }
  `}
`;

const Separator = styled.span`
  ${({ theme }) => css`
    flex: none;
    color: ${theme.colorTextTertiary};
  `}
`;

const asNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

function FilterRange({
  source,
  column,
  nodeId,
  props,
  title,
  setFilterValue,
}: CanvasRendererProps & { source: DataSource; column: string }) {
  const initialFilters = useContext(CanvasInitialFiltersContext);
  const hydratedRange = initialFilters.filter[nodeId] as
    | Partial<RangeFilterValue>
    | undefined;
  const [minVal, setMinVal] = useState<number | null>(() =>
    hydratedRange && hydratedRange.min !== undefined
      ? asNumber(hydratedRange.min)
      : asNumber(props?.defaultMin),
  );
  const [maxVal, setMaxVal] = useState<number | null>(() =>
    hydratedRange && hydratedRange.max !== undefined
      ? asNumber(hydratedRange.max)
      : asNumber(props?.defaultMax),
  );
  const minBound = asNumber(props?.minValue) ?? undefined;
  const maxBound = asNumber(props?.maxValue) ?? undefined;
  const step = asNumber(props?.step) ?? undefined;

  const publish = useFilterPublisher(nodeId, setFilterValue, () => {
    setMinVal(null);
    setMaxVal(null);
  });

  useEffect(() => {
    const hasMin = minVal !== null;
    const hasMax = maxVal !== null;
    if (!column || (!source.datasetId && !source.semanticViewId)) {
      publish(null);
      return;
    }
    const value: RangeFilterValue | null =
      hasMin || hasMax
        ? {
            ...(source.datasetId
              ? { datasetId: source.datasetId }
              : { semanticViewId: source.semanticViewId }),
            column,
            ...(hasMin ? { min: minVal } : {}),
            ...(hasMax ? { max: maxVal } : {}),
          }
        : null;
    publish(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minVal, maxVal]);

  return (
    <FilterField label={filterLabel(title, column)}>
      <Row data-test="canvas-filter-range">
        <InputNumber
          aria-label={t('Minimum')}
          placeholder={t('Min')}
          min={minBound}
          max={maxVal ?? maxBound}
          step={step}
          value={minVal}
          onChange={value =>
            setMinVal(typeof value === 'number' && Number.isFinite(value) ? value : null)
          }
        />
        <Separator>–</Separator>
        <InputNumber
          aria-label={t('Maximum')}
          placeholder={t('Max')}
          min={minVal ?? minBound}
          max={maxBound}
          step={step}
          value={maxVal}
          onChange={value =>
            setMaxVal(typeof value === 'number' && Number.isFinite(value) ? value : null)
          }
        />
      </Row>
    </FilterField>
  );
}

/**
 * A numeric min/max range filter on one dataset column or semantic dimension.
 */
export default function FilterRangeRenderer(widget: CanvasRendererProps) {
  const source = filterSourceOf(widget.props);
  const column =
    typeof widget.props?.column === 'string' ? widget.props.column : '';
  const sourceKey = JSON.stringify([
    widget.canvasId,
    widget.nodeId,
    source,
    column,
  ]);
  return (
    <FilterRange
      key={sourceKey}
      {...widget}
      source={source}
      column={column}
    />
  );
}
