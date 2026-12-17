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
import type { CanvasRendererProps } from 'src/core/canvas/types';
import { css, styled, SupersetTheme } from '@apache-superset/core/theme';
import { Icons } from '@superset-ui/core/components';
import { datasourceOf, type DataBinding } from './echarts/chartData';
import { renderTemplate } from './markdownTemplate';
import { dataFilters, useWidgetRows } from './useWidgetRows';
import WithQuery from './WithQuery';
import { WidgetError, WidgetSkeleton } from './WidgetStates';

type CalloutVariant = 'info' | 'success' | 'warning' | 'error' | 'neutral';

const VARIANTS: ReadonlySet<string> = new Set<CalloutVariant>([
  'info',
  'success',
  'warning',
  'error',
  'neutral',
]);

const variantColors = (theme: SupersetTheme, variant: CalloutVariant) => {
  switch (variant) {
    case 'success':
      return {
        bg: theme.colorSuccessBg,
        border: theme.colorSuccessBorder,
        accent: theme.colorSuccess,
      };
    case 'warning':
      return {
        bg: theme.colorWarningBg,
        border: theme.colorWarningBorder,
        accent: theme.colorWarning,
      };
    case 'error':
      return {
        bg: theme.colorErrorBg,
        border: theme.colorErrorBorder,
        accent: theme.colorError,
      };
    case 'neutral':
      return {
        bg: theme.colorFillQuaternary,
        border: theme.colorBorderSecondary,
        accent: theme.colorTextSecondary,
      };
    default:
      return {
        bg: theme.colorInfoBg,
        border: theme.colorInfoBorder,
        accent: theme.colorInfo,
      };
  }
};

const Banner = styled.div<{ $variant: CalloutVariant }>`
  ${({ theme, $variant }) => {
    const palette = variantColors(theme, $variant);
    return css`
      height: 100%;
      box-sizing: border-box;
      display: flex;
      align-items: flex-start;
      gap: ${theme.sizeUnit * 2.5}px;
      padding: ${theme.sizeUnit * 2.5}px ${theme.sizeUnit * 3}px;
      background-color: ${palette.bg};
      border: ${theme.lineWidth}px ${theme.lineType} ${palette.border};
      border-left: ${theme.sizeUnit}px solid ${palette.accent};
      border-radius: ${theme.borderRadius}px;
      overflow: auto;
    `;
  }}
`;

const IconWrap = styled.span<{ $variant: CalloutVariant }>`
  ${({ theme, $variant }) => css`
    flex: none;
    line-height: 1;
    margin-top: 2px;
    color: ${variantColors(theme, $variant).accent};
  `}
`;

const Body = styled.div`
  ${({ theme }) => css`
    display: flex;
    flex-direction: column;
    gap: ${theme.sizeUnit}px;
    min-width: 0;
  `}
`;

const Heading = styled.div`
  ${({ theme }) => css`
    font-weight: ${theme.fontWeightStrong};
    font-size: ${theme.fontSize}px;
    color: ${theme.colorTextHeading};
  `}
`;

const Text = styled.div`
  ${({ theme }) => css`
    font-size: ${theme.fontSizeSM}px;
    color: ${theme.colorText};
    white-space: pre-wrap;
  `}
`;

const VariantIcon = ({ variant }: { variant: CalloutVariant }) => {
  switch (variant) {
    case 'success':
      return <Icons.CheckCircleOutlined iconSize="m" />;
    case 'warning':
      return <Icons.WarningOutlined iconSize="m" />;
    case 'error':
      return <Icons.CloseCircleOutlined iconSize="m" />;
    case 'neutral':
      return <Icons.BulbOutlined iconSize="m" />;
    default:
      return <Icons.InfoCircleOutlined iconSize="m" />;
  }
};

/**
 * Renders the `callout` widget: a semantic banner or section header with
 * optional `{{column}}` interpolation when `dataBinding` is set.
 */
export default function CalloutRenderer(widget: CanvasRendererProps) {
  const { props, refreshKey } = widget;
  const binding = props?.dataBinding as DataBinding | undefined;
  const data = useWidgetRows(widget, dataFilters(widget), refreshKey);

  const rawVariant = props?.variant;
  const variant: CalloutVariant =
    typeof rawVariant === 'string' && VARIANTS.has(rawVariant)
      ? (rawVariant as CalloutVariant)
      : 'info';
  const heading = typeof props?.title === 'string' ? props.title : '';
  const rawContent = typeof props?.content === 'string' ? props.content : '';

  if (data.datasource && data.loading && data.rows.length === 0) {
    return <WidgetSkeleton shape="text" />;
  }
  if (data.error) {
    return <WidgetError message={data.error} onRetry={data.retry} />;
  }

  const content = datasourceOf(binding)
    ? renderTemplate(rawContent, data.rows)
    : rawContent;

  return (
    <WithQuery
      query={data.query}
      language={data.language}
      datasource={data.datasource}
    >
      <Banner $variant={variant} data-test="canvas-callout">
        <IconWrap $variant={variant}>
          <VariantIcon variant={variant} />
        </IconWrap>
        <Body>
          {heading && <Heading>{heading}</Heading>}
          {content && <Text>{content}</Text>}
        </Body>
      </Banner>
    </WithQuery>
  );
}
