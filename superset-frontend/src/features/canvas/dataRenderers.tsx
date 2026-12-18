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
import type { ColDef, RowClickedEvent } from 'ag-grid-community';
import type { CanvasRendererProps } from 'src/core/canvas/types';
import { t } from '@apache-superset/core/translation';
import { css, styled, useTheme } from '@apache-superset/core/theme';
import {
  getNumberFormatter,
  NumberFormats,
  NumberFormatter,
} from '@superset-ui/core';
import {
  Icons,
  Input,
  Statistic,
  ThemedAgGridReact,
  Tooltip,
  Typography,
} from '@superset-ui/core/components';
import { CanvasCrossFilterContext } from './crossFilters';
import type { DataBinding, SelectFilterValue } from './echarts/chartData';
import { dataFilters, useWidgetRows } from './useWidgetRows';
import WithQuery from './WithQuery';
import { WidgetError, WidgetNoData, WidgetSkeleton } from './WidgetStates';

type Props = CanvasRendererProps;

const Tile = styled.div`
  ${({ theme }) => css`
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: ${theme.sizeUnit}px;
  `}
`;

/** Shown for a metric with no value, which SMART_NUMBER would print as "null". */
export const NO_VALUE = '--';

const text = (value: unknown): string =>
  typeof value === 'string' ? value : '';

/** What each metric of a binding is called in its rows. */
const metricLabels = (binding: unknown): string[] => {
  const metrics = (binding as { metrics?: unknown[] } | undefined)?.metrics;
  if (!Array.isArray(metrics)) return [];
  return metrics
    .map(metric =>
      typeof metric === 'string'
        ? metric
        : (metric as { label?: unknown } | null)?.label,
    )
    .filter((label): label is string => typeof label === 'string');
};

/**
 * The metric as a compact number, with the full figure in a tooltip. Asking
 * for decimal places shows the full figure instead.
 */
export function formatMetric(
  value: number | null | undefined,
  decimals = 0,
): { short: string; full: string } {
  if (value === null || value === undefined || Number.isNaN(value)) {
    return { short: NO_VALUE, full: NO_VALUE };
  }
  const full = getNumberFormatter(decimals > 0 ? `,.${decimals}f` : ',')(value);
  return {
    short:
      decimals > 0
        ? full
        : getNumberFormatter(NumberFormats.SMART_NUMBER)(value),
    full,
  };
}

/** The first row's value of the tile's metric, as a big number. */
export function MetricTileRenderer(widget: Props) {
  const { props, refreshKey, title } = widget;
  const theme = useTheme();
  const filters = dataFilters(widget);
  const { rows, loading, error, query, language, datasource, retry } =
    useWidgetRows(widget, filters, refreshKey);
  if (loading && rows.length === 0) return <WidgetSkeleton shape="metric" />;
  if (error) return <WidgetError message={error} onRetry={retry} />;
  if (rows.length === 0)
    return (
      <WithQuery query={query} language={language} datasource={datasource}>
        <WidgetNoData filtered={filters.length > 0} />
      </WithQuery>
    );
  const [row] = rows;
  // The binding's own metric first: a dimension can be numeric too.
  const column =
    metricLabels(props?.dataBinding).find(label => label in row) ??
    Object.keys(row).find(key => typeof row[key] === 'number');
  const raw = column ? row[column] : undefined;
  const value = typeof raw === 'number' ? raw : null;
  const decimals = typeof props?.decimals === 'number' ? props.decimals : 0;
  const { short, full } = formatMetric(value, decimals);
  // Nothing to prefix or suffix when there is no value: `$--%` reads wrong.
  const prefix = value === null ? '' : text(props?.prefix);
  const suffix = value === null ? '' : text(props?.suffix);
  // The card's title is the label; only an untitled tile names it here.
  const label = title ? '' : text(props?.label) || column;
  return (
    <WithQuery
      query={query}
      language={language}
      datasource={datasource}
      rows={rows}
    >
      <Tile>
        <Tooltip
          title={value === null ? undefined : `${prefix}${full}${suffix}`}
        >
          {/* Prefix and suffix in the value: antd's own add a gap, `$ 10M`. */}
          <Statistic
            value={`${prefix}${short}${suffix}`}
            formatter={() => `${prefix}${short}${suffix}`}
            styles={{
              content: {
                fontSize: theme.fontSizeHeading3,
                fontWeight: theme.fontWeightStrong,
              },
            }}
            data-test="canvas-metric-value"
          />
        </Tooltip>
        {label && <Typography.Text type="secondary">{label}</Typography.Text>}
      </Tile>
    </WithQuery>
  );
}

interface ColorRule {
  positive?: string;
  negative?: string;
  threshold?: number;
}

interface ColumnDef extends Partial<ColDef> {
  field?: string;
  headerName?: string;
  headerBg?: string;
  headerColor?: string;
  colorRule?: ColorRule;
}

const TableShell = styled.div`
  ${({ theme }) => css`
    width: 100%;
    height: 100%;
    display: flex;
    flex-direction: column;
    gap: ${theme.sizeUnit * 1.5}px;
    min-height: 160px;
  `}
`;

const TableContainer = styled.div`
  width: 100%;
  flex: 1;
  min-height: 120px;
`;

const SearchRow = styled.div`
  ${({ theme }) => css`
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: ${theme.sizeUnit * 2}px;
  `}
`;

const RowCount = styled.span`
  ${({ theme }) => css`
    color: ${theme.colorTextTertiary};
    font-size: ${theme.fontSizeSM}px;
  `}
`;

const SearchBox = styled.div`
  width: 220px;
  max-width: 100%;
`;

const DEFAULT_COL_DEF: ColDef = {
  resizable: true,
  sortable: true,
  flex: 1,
  minWidth: 100,
};

/**
 * How a table column's numbers read: a metric in Superset's default number
 * format, as a classic table shows it; any other numeric column grouped,
 * with two decimals throughout once any of its values has a fraction.
 */
export function columnNumberFormatter(
  field: string,
  rows: Record<string, unknown>[],
  metrics: string[],
): NumberFormatter {
  if (metrics.includes(field)) return getNumberFormatter();
  const integers = rows.every(row => {
    const value = row[field];
    return typeof value !== 'number' || Number.isInteger(value);
  });
  return getNumberFormatter(integers ? ',d' : ',.2f');
}

/** The query's rows as a table; `columnDefs` picks and names the columns. */
export function TableRenderer(widget: Props) {
  const { props, refreshKey, nodeId, crossFiltersEnabled, setCrossFilter } =
    widget;
  const theme = useTheme();
  const activeCrossFilters = useContext(CanvasCrossFilterContext);
  const hasActiveCrossFilter = activeCrossFilters[nodeId] !== undefined;
  const [selectedValue, setSelectedValue] = useState<string | undefined>(
    undefined,
  );
  const [quickFilter, setQuickFilter] = useState('');
  useEffect(() => {
    if (!hasActiveCrossFilter) {
      setSelectedValue(undefined);
    }
  }, [hasActiveCrossFilter]);

  const filters = dataFilters(widget);
  const { rows, loading, error, query, language, datasource, retry } =
    useWidgetRows(widget, filters, refreshKey);
  const defs = (props?.columnDefs ?? []) as ColumnDef[];
  const binding = props?.dataBinding as DataBinding | undefined;
  const primaryDimension = binding?.dimensions?.[0];
  const canCrossFilter =
    crossFiltersEnabled &&
    Boolean(primaryDimension) &&
    Boolean(binding?.datasetId || binding?.semanticViewId);

  const headerBg =
    typeof props?.headerBg === 'string' && props.headerBg.trim()
      ? props.headerBg.trim()
      : undefined;
  const headerColor =
    typeof props?.headerColor === 'string' && props.headerColor.trim()
      ? props.headerColor.trim()
      : undefined;

  const themeOverrides = useMemo(
    () => ({
      headerBackgroundColor: headerBg ?? theme.colorBgLayout,
      ...(headerColor ? { headerTextColor: headerColor } : {}),
    }),
    [headerBg, headerColor, theme.colorBgLayout],
  );

  const columns = useMemo<ColDef[]>(() => {
    const fields = defs.length
      ? defs.filter(def => def.field)
      : Object.keys(rows[0] ?? {}).map(field => ({ field }) as ColumnDef);
    const metrics = metricLabels(binding);
    return fields.map(def => {
      const {
        headerBg: colBg,
        headerColor: colColor,
        colorRule,
        ...rest
      } = def;
      const field = def.field as string;
      const format = columnNumberFormatter(field, rows, metrics);
      const formatValue = (value: unknown): string =>
        typeof value === 'number' ? format(value) : String(value ?? '');
      const headerName = def.headerName || field;
      const existingHeaderStyle =
        rest.headerStyle && typeof rest.headerStyle === 'object'
          ? (rest.headerStyle as Record<string, string>)
          : undefined;
      const mergedHeaderStyle =
        colBg || colColor || existingHeaderStyle
          ? {
              ...existingHeaderStyle,
              ...(colBg ? { backgroundColor: colBg } : {}),
              ...(colColor ? { color: colColor } : {}),
            }
          : undefined;
      return {
        ...rest,
        field,
        headerName,
        headerTooltip: rest.headerTooltip ?? headerName,
        ...(mergedHeaderStyle ? { headerStyle: mergedHeaderStyle } : {}),
        ...(colorRule && !rest.cellStyle
          ? {
              cellStyle: params => {
                if (typeof params.value !== 'number') return null;
                const threshold = colorRule.threshold ?? 0;
                if (params.value > threshold) {
                  return { color: colorRule.positive || theme.colorSuccess };
                }
                if (params.value < threshold) {
                  return { color: colorRule.negative || theme.colorError };
                }
                return null;
              },
            }
          : {}),
        valueFormatter:
          rest.valueFormatter ?? (params => formatValue(params.value)),
        tooltipValueGetter:
          rest.tooltipValueGetter ?? (params => formatValue(params.value)),
      };
    });
  }, [defs, rows, binding, theme.colorSuccess, theme.colorError]);

  const showSearch = props?.searchable === true;
  const enablePagination =
    props?.pagination === true ||
    (props?.pagination !== false && rows.length > 100);
  const pageSize =
    typeof props?.pageSize === 'number' && props.pageSize >= 5
      ? props.pageSize
      : 50;

  if (loading && rows.length === 0) return <WidgetSkeleton shape="table" />;
  if (error) return <WidgetError message={error} onRetry={retry} />;
  if (rows.length === 0) {
    return (
      <WithQuery query={query} language={language} datasource={datasource}>
        <WidgetNoData filtered={filters.length > 0} />
      </WithQuery>
    );
  }
  return (
    <WithQuery
      query={query}
      language={language}
      datasource={datasource}
      rows={rows}
    >
      <TableShell data-test="canvas-ag-grid-table" data-canvas-no-drag>
        {showSearch && (
          <SearchRow>
            <RowCount>{t('%s rows', rows.length)}</RowCount>
            <SearchBox>
              <Input
                allowClear
                prefix={
                  <Icons.SearchOutlined
                    iconSize="s"
                    iconColor={theme.colorTextTertiary}
                  />
                }
                placeholder={t('Search…')}
                value={quickFilter}
                onChange={event => setQuickFilter(event.target.value)}
                data-test="canvas-table-search"
              />
            </SearchBox>
          </SearchRow>
        )}
        <TableContainer>
          <ThemedAgGridReact
            rowData={rows}
            columnDefs={columns}
            defaultColDef={DEFAULT_COL_DEF}
            themeOverrides={themeOverrides}
            quickFilterText={quickFilter || undefined}
            pagination={enablePagination}
            paginationPageSize={pageSize}
            loading={loading}
            tooltipShowDelay={250}
            tooltipInteraction
            onRowClicked={
              canCrossFilter && primaryDimension
                ? (event: RowClickedEvent) => {
                    const record = event.data as
                      | Record<string, unknown>
                      | undefined;
                    if (!record) return;
                    const raw = record[primaryDimension];
                    const cellVal =
                      raw !== undefined && raw !== null ? String(raw) : '';
                    if (!cellVal) return;
                    const isSelected = cellVal === selectedValue;
                    const next = isSelected ? undefined : cellVal;
                    setSelectedValue(next);
                    if (!next) {
                      setCrossFilter(undefined);
                    } else {
                      const filter: SelectFilterValue = {
                        ...(binding?.datasetId
                          ? { datasetId: binding.datasetId }
                          : { semanticViewId: binding?.semanticViewId }),
                        column: primaryDimension,
                        values: [next],
                      };
                      setCrossFilter(filter);
                    }
                  }
                : undefined
            }
            getRowStyle={
              canCrossFilter && primaryDimension
                ? params => {
                    const record = params.data as
                      | Record<string, unknown>
                      | undefined;
                    const raw = record?.[primaryDimension];
                    const cellVal =
                      raw !== undefined && raw !== null ? String(raw) : '';
                    const isSelected =
                      Boolean(cellVal) && cellVal === selectedValue;
                    return {
                      cursor: 'pointer',
                      ...(isSelected
                        ? { backgroundColor: theme.colorPrimaryBg }
                        : {}),
                    };
                  }
                : undefined
            }
          />
        </TableContainer>
      </TableShell>
    </WithQuery>
  );
}
