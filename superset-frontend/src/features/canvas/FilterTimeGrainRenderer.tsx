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
import type {
  TimeGrain,
  TimeGrainCustomizationValue,
} from './echarts/chartData';
import FilterField from './FilterField';
import { useFilterPublisher } from './filterBar';
import { CanvasInitialFiltersContext } from './initialFilters';

const ALL_GRAINS: TimeGrain[] = ['PT1H', 'P1D', 'P1W', 'P1M', 'P3M', 'P1Y'];

const GRAIN_LABELS: Record<TimeGrain, () => string> = {
  PT1H: () => t('Hour'),
  P1D: () => t('Day'),
  P1W: () => t('Week'),
  P1M: () => t('Month'),
  P3M: () => t('Quarter'),
  P1Y: () => t('Year'),
};

const isGrain = (value: unknown): value is TimeGrain =>
  typeof value === 'string' && ALL_GRAINS.includes(value as TimeGrain);

function FilterTimeGrain({
  nodeId,
  props,
  title,
  setCustomizationValue,
}: CanvasRendererProps) {
  const initialFilters = useContext(CanvasInitialFiltersContext);
  const [grain, setGrain] = useState<TimeGrain | undefined>(() => {
    const hydrated = initialFilters.customization[nodeId] as
      | Partial<TimeGrainCustomizationValue>
      | undefined;
    if (hydrated?.kind === 'time_grain' && isGrain(hydrated.timeGrain)) {
      return hydrated.timeGrain;
    }
    return isGrain(props?.defaultGrain) ? props.defaultGrain : undefined;
  });
  const publish = useFilterPublisher(nodeId, setCustomizationValue, () =>
    setGrain(undefined),
  );

  useEffect(() => {
    const value: TimeGrainCustomizationValue | null = grain
      ? { kind: 'time_grain', timeGrain: grain }
      : null;
    publish(value);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grain]);

  const options = useMemo(() => {
    const raw = Array.isArray(props?.options)
      ? props.options.filter(isGrain)
      : [];
    const list = raw.length > 0 ? raw : ALL_GRAINS;
    return list.map(value => ({ value, label: GRAIN_LABELS[value]() }));
  }, [props?.options]);

  const label = title || t('Time grain');
  return (
    <FilterField label={label}>
      <Select
        ariaLabel={label}
        allowClear
        placeholder={t('Default')}
        options={options}
        value={grain}
        onChange={value => setGrain(isGrain(value) ? value : undefined)}
      />
    </FilterField>
  );
}

/**
 * Time grain customization switcher driving both saved charts and native
 * Canvas time-series widgets in its customization scope.
 */
export default function FilterTimeGrainRenderer(widget: CanvasRendererProps) {
  const key = JSON.stringify([
    widget.canvasId,
    widget.nodeId,
    widget.props?.defaultGrain ?? null,
  ]);
  return <FilterTimeGrain key={key} {...widget} />;
}
