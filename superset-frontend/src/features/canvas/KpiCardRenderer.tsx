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
import { useEffect, useMemo, useRef } from 'react';
import type { CanvasRendererProps } from 'src/core/canvas/types';
import { getMetricLabel, getNumberFormatter } from '@superset-ui/core';
import { css, styled, useTheme } from '@apache-superset/core/theme';
import { Icons } from '@superset-ui/core/components';
import type { DataBinding } from './echarts/chartData';
import { dataFilters, useWidgetRows } from './useWidgetRows';
import WithQuery from './WithQuery';
import { WidgetError, WidgetNoData, WidgetSkeleton } from './WidgetStates';

const Card = styled.div`
  ${({ theme }) => css`
    height: 100%;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    gap: ${theme.sizeUnit * 2}px;
    min-height: 0;
  `}
`;

const HeadlineRow = styled.div`
  ${({ theme }) => css`
    display: flex;
    align-items: baseline;
    flex-wrap: wrap;
    gap: ${theme.sizeUnit * 2}px;
  `}
`;

const Value = styled.div`
  ${({ theme }) => css`
    font-size: ${theme.fontSizeHeading2}px;
    font-weight: ${theme.fontWeightStrong};
    line-height: ${theme.lineHeightHeading2};
    color: ${theme.colorTextHeading};
    font-variant-numeric: tabular-nums;
  `}
`;

const Delta = styled.span<{ $tone: 'positive' | 'negative' | 'neutral' }>`
  ${({ theme, $tone }) => css`
    display: inline-flex;
    align-items: center;
    gap: ${theme.sizeUnit / 2}px;
    font-size: ${theme.fontSizeSM}px;
    font-weight: ${theme.fontWeightStrong};
    color: ${
      $tone === 'positive'
        ? theme.colorSuccess
        : $tone === 'negative'
          ? theme.colorError
          : theme.colorTextSecondary
    };
  `}
`;

const Subtitle = styled.div`
  ${({ theme }) => css`
    color: ${theme.colorTextSecondary};
    font-size: ${theme.fontSizeSM}px;
  `}
`;

const SparklineBox = styled.div`
  width: 100%;
  flex: 1;
  min-height: 44px;
`;

const toNumber = (value: unknown): number | undefined => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
};

/**
 * Renders the `kpi-card` widget: headline formatted metric, optional
 * percentage comparison delta, subtitle, and optional inline sparkline.
 */
export default function KpiCardRenderer(widget: CanvasRendererProps) {
  const { props, refreshKey } = widget;
  const theme = useTheme();
  const sparklineRef = useRef<HTMLDivElement>(null);
  const data = useWidgetRows(widget, dataFilters(widget), refreshKey);

  const binding = props?.dataBinding as DataBinding | undefined;
  const firstMetric = binding?.metrics?.[0];
  const metricKey =
    typeof props?.metric === 'string' && props.metric
      ? props.metric
      : firstMetric !== undefined
        ? getMetricLabel(firstMetric as Parameters<typeof getMetricLabel>[0])
        : undefined;
  const comparisonKey =
    typeof props?.comparisonMetric === 'string' && props.comparisonMetric
      ? props.comparisonMetric
      : undefined;
  const sparklineDim =
    typeof props?.sparklineDimension === 'string' && props.sparklineDimension
      ? props.sparklineDimension
      : binding?.dimensions?.[0];
  const format = typeof props?.format === 'string' ? props.format : undefined;
  const subtitle =
    typeof props?.subtitle === 'string' ? props.subtitle : undefined;
  const higherIsBetter = props?.higherIsBetter !== false;

  const { headline, comparison, seriesValues, seriesLabels } = useMemo(() => {
    if (data.rows.length === 0) {
      return {
        headline: undefined,
        comparison: undefined,
        seriesValues: [] as number[],
        seriesLabels: [] as string[],
      };
    }
    const key = metricKey ?? Object.keys(data.rows[0])[0];
    const lastRow = data.rows[data.rows.length - 1];
    const values = data.rows
      .map(row => toNumber(row[key]))
      .filter((v): v is number => v !== undefined);
    const labels = sparklineDim
      ? data.rows.map(row => String(row[sparklineDim] ?? ''))
      : data.rows.map((_, idx) => String(idx + 1));

    const current = toNumber(lastRow[key]);
    let prev: number | undefined;
    if (comparisonKey) {
      prev = toNumber(lastRow[comparisonKey]);
    } else if (values.length >= 2) {
      prev = values[values.length - 2];
    }
    return {
      headline: current,
      comparison: prev,
      seriesValues: values,
      seriesLabels: labels,
    };
  }, [data.rows, metricKey, comparisonKey, sparklineDim]);

  const showSparkline = seriesValues.length >= 2;
  const sparklineKey = JSON.stringify([seriesLabels, seriesValues]);

  useEffect(() => {
    if (!showSparkline || !sparklineRef.current) return undefined;
    let disposed = false;
    let chart: { dispose: () => void; resize: () => void } | undefined;
    let observer: ResizeObserver | undefined;
    (async () => {
      const echarts = await import('echarts');
      if (disposed || !sparklineRef.current) return;
      const instance = echarts.init(sparklineRef.current);
      instance.setOption({
        animation: false,
        grid: { left: 2, right: 2, top: 4, bottom: 2 },
        tooltip: {
          trigger: 'axis',
          confine: true,
        },
        xAxis: {
          type: 'category',
          show: false,
          boundaryGap: false,
          data: seriesLabels,
        },
        yAxis: {
          type: 'value',
          show: false,
          scale: true,
        },
        series: [
          {
            type: 'line',
            data: seriesValues,
            showSymbol: false,
            smooth: true,
            lineStyle: { width: 2, color: theme.colorPrimary },
            areaStyle: { color: theme.colorPrimaryBg, opacity: 0.45 },
          },
        ],
      });
      chart = instance;
      observer = new ResizeObserver(() => instance.resize());
      observer.observe(sparklineRef.current);
    })();
    return () => {
      disposed = true;
      observer?.disconnect();
      chart?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showSparkline, sparklineKey, theme.colorPrimary, theme.colorPrimaryBg]);

  if (data.datasource && data.loading && data.rows.length === 0) {
    return <WidgetSkeleton shape="metric" />;
  }
  if (data.error) {
    return <WidgetError message={data.error} onRetry={data.retry} />;
  }
  if (data.rows.length === 0 || headline === undefined) {
    return <WidgetNoData filtered={dataFilters(widget).length > 0} />;
  }

  const formatted = getNumberFormatter(format)(headline);
  let deltaPct: number | undefined;
  if (comparison !== undefined && comparison !== 0) {
    deltaPct = (headline - comparison) / Math.abs(comparison);
  }
  const deltaTone: 'positive' | 'negative' | 'neutral' =
    deltaPct === undefined || deltaPct === 0
      ? 'neutral'
      : (deltaPct > 0) === higherIsBetter
        ? 'positive'
        : 'negative';

  return (
    <WithQuery
      query={data.query}
      language={data.language}
      datasource={data.datasource}
      rows={data.rows}
    >
      <Card data-test="canvas-kpi-card">
        <div>
          <HeadlineRow>
            <Value>{formatted}</Value>
            {deltaPct !== undefined && (
              <Delta $tone={deltaTone} data-test="canvas-kpi-delta">
                {deltaPct > 0 ? (
                  <Icons.ArrowUpOutlined iconSize="xs" />
                ) : deltaPct < 0 ? (
                  <Icons.ArrowDownOutlined iconSize="xs" />
                ) : null}
                {`${deltaPct > 0 ? '+' : ''}${(deltaPct * 100).toFixed(1)}%`}
              </Delta>
            )}
          </HeadlineRow>
          {subtitle && <Subtitle>{subtitle}</Subtitle>}
        </div>
        {showSparkline && (
          <SparklineBox
            ref={sparklineRef}
            data-test="canvas-kpi-sparkline"
            data-canvas-no-drag
          />
        )}
      </Card>
    </WithQuery>
  );
}
