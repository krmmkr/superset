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
import { useContext, useEffect, useMemo, useState } from 'react';
import type { CanvasRendererProps } from 'src/core/canvas/types';
import { t } from '@apache-superset/core/translation';
import { Select } from '@superset-ui/core/components';
import {
  filterSourceOf,
  type DataSource,
  type GroupByCustomizationValue,
} from './echarts/chartData';
import FilterField from './FilterField';
import { useFilterPublisher } from './filterBar';
import { CanvasInitialFiltersContext } from './initialFilters';

const strings = (value: unknown): string[] =>
  Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item !== '')
    : [];

function FilterGroupBy({
  source,
  nodeId,
  props,
  title,
  setCustomizationValue,
}: CanvasRendererProps & { source: DataSource }) {
  const multiSelect = props?.multiSelect !== false;
  const initialFilters = useContext(CanvasInitialFiltersContext);
  const [selected, setSelected] = useState<string[]>(() => {
    const hydrated = initialFilters.customization[nodeId] as
      | Partial<GroupByCustomizationValue>
      | undefined;
    if (hydrated?.kind === 'group_by' && Array.isArray(hydrated.columns)) {
      return strings(hydrated.columns);
    }
    return strings(props?.defaultColumns);
  });
  const publish = useFilterPublisher(nodeId, setCustomizationValue, () =>
    setSelected([]),
  );

  useEffect(() => {
    const value: GroupByCustomizationValue | null =
      selected.length > 0 && (source.datasetId || source.semanticViewId)
        ? {
            kind: 'group_by',
            ...(source.datasetId
              ? { datasetId: source.datasetId }
              : { semanticViewId: source.semanticViewId }),
            columns: selected,
          }
        : null;
    publish(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected]);

  const options = useMemo(
    () => strings(props?.options).map(col => ({ label: col, value: col })),
    [props?.options],
  );

  const label = title || t('Group by');
  return (
    <FilterField label={label}>
      <Select
        ariaLabel={label}
        mode={multiSelect ? 'multiple' : 'single'}
        oneLine={multiSelect}
        allowClear
        placeholder={t('Default')}
        options={options}
        value={multiSelect ? selected : selected[0]}
        onChange={value => {
          if (Array.isArray(value)) {
            setSelected(value.map(String));
          } else if (typeof value === 'string' && value) {
            setSelected([value]);
          } else {
            setSelected([]);
          }
        }}
      />
    </FilterField>
  );
}

/**
 * Dynamic group-by switcher for saved charts in its customization scope.
 */
export default function FilterGroupByRenderer(widget: CanvasRendererProps) {
  const source = filterSourceOf(widget.props);
  const key = JSON.stringify([widget.canvasId, widget.nodeId, source]);
  return <FilterGroupBy key={key} {...widget} source={source} />;
}
