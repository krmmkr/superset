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
import { useCallback, useMemo, useRef } from 'react';
import { Behavior, type DataMask, NO_TIME_RANGE } from '@superset-ui/core';
import DateTimeFilterPlugin from 'src/filters/components/DateTimeFilter/DateTimeFilterPlugin';
import type { PluginFilterDateTimeQueryFormData } from 'src/filters/components/DateTimeFilter/types';
import { RESPONSIVE_WIDTH } from 'src/filters/components/common';

export interface CanvasDateTimeFilterControlProps {
  name: string;
  value?: string;
  onChange: (value?: string) => void;
}

const NOOP = () => {};
const BEHAVIORS: Behavior[] = [Behavior.NativeFilter];

/**
 * Adapts the custom DateTimeFilterPlugin to the `{ name, value, onChange }`
 * contract expected by Canvas's `FilterTimeRangeRenderer`.
 */
export default function CanvasDateTimeFilterControl({
  name,
  value = NO_TIME_RANGE,
  onChange,
}: CanvasDateTimeFilterControlProps) {
  const inputRef = useRef<HTMLDivElement>(null);

  const formData = useMemo(
    () =>
      ({
        datasource: '',
        viz_type: 'filter_datetime',
        inView: true,
        height: 32,
        width: RESPONSIVE_WIDTH,
      }) as unknown as PluginFilterDateTimeQueryFormData,
    [],
  );

  const filterState = useMemo(
    () => ({
      value: value && value !== NO_TIME_RANGE ? value : null,
    }),
    [value],
  );

  const setDataMask = useCallback(
    (dataMask: DataMask) => {
      const next = dataMask.filterState?.value;
      onChange(typeof next === 'string' && next ? next : NO_TIME_RANGE);
    },
    [onChange],
  );

  return (
    <div
      data-test={`canvas-datetime-filter-${name}`}
      style={{ width: '100%' }}
    >
      <DateTimeFilterPlugin
        formData={formData}
        filterState={filterState}
        behaviors={BEHAVIORS}
        width={RESPONSIVE_WIDTH}
        height={32}
        inputRef={inputRef}
        setDataMask={setDataMask}
        setFocusedFilter={NOOP}
        unsetFocusedFilter={NOOP}
        setHoveredFilter={NOOP}
        unsetHoveredFilter={NOOP}
        setFilterActive={NOOP}
      />
    </div>
  );
}
