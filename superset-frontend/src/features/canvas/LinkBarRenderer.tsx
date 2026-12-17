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
import { css, styled } from '@apache-superset/core/theme';
import { Button, Icons } from '@superset-ui/core/components';

interface LinkItem {
  label: string;
  url: string;
  variant?: 'default' | 'primary' | 'link';
  openInNewTab?: boolean;
}

const isSafeUrl = (url: string): boolean => {
  const trimmed = url.trim();
  if (trimmed.startsWith('/')) return !trimmed.startsWith('//');
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
};

const Row = styled.nav<{ $align: 'left' | 'center' | 'right' }>`
  ${({ theme, $align }) => css`
    height: 100%;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: ${
      $align === 'center'
        ? 'center'
        : $align === 'right'
          ? 'flex-end'
          : 'flex-start'
    };
    gap: ${theme.sizeUnit * 2}px;
  `}
`;

const parseItems = (raw: unknown): LinkItem[] => {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap(entry => {
    if (!entry || typeof entry !== 'object') return [];
    const { label, url, variant, openInNewTab } = entry as Partial<LinkItem>;
    if (
      typeof label !== 'string' ||
      !label.trim() ||
      typeof url !== 'string' ||
      !isSafeUrl(url)
    ) {
      return [];
    }
    return [
      {
        label: label.trim(),
        url: url.trim(),
        variant:
          variant === 'primary' || variant === 'link' ? variant : 'default',
        openInNewTab: Boolean(openInNewTab),
      },
    ];
  });
};

/**
 * Renders the `link-bar` widget: a horizontal row of navigation buttons to
 * other canvases, dashboards, Explore views, or safe external URLs.
 */
export default function LinkBarRenderer({ props }: CanvasRendererProps) {
  const items = parseItems(props?.items);
  const align =
    props?.align === 'center' || props?.align === 'right'
      ? props.align
      : 'left';

  if (items.length === 0) return null;

  return (
    <Row $align={align} data-test="canvas-link-bar">
      {items.map((item, index) => (
        <Button
          key={`${item.label}:${index}`}
          buttonStyle={
            item.variant === 'primary'
              ? 'primary'
              : item.variant === 'link'
                ? 'link'
                : 'secondary'
          }
          buttonSize="small"
          href={item.url}
          target={item.openInNewTab ? '_blank' : undefined}
          rel={item.openInNewTab ? 'noopener noreferrer' : undefined}
          icon={
            item.openInNewTab ? <Icons.LinkOutlined iconSize="xs" /> : undefined
          }
        >
          {item.label}
        </Button>
      ))}
    </Row>
  );
}
