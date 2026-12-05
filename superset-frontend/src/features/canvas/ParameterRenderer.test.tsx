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
import type { canvas as canvasApi } from '@apache-superset/core';
import { fireEvent, render, screen } from 'spec/helpers/testing-library';
import ParameterRenderer from './ParameterRenderer';

function makeWidgetProps(
  overrides: Partial<canvasApi.CanvasWidgetProps> = {},
): canvasApi.CanvasWidgetProps {
  return {
    nodeId: 'p1',
    canvasId: 1,
    widgetType: 'parameter',
    props: {},
    filters: [],
    crossFilters: [],
    customizations: [],
    events: [],
    refreshKey: 0,
    childNodes: [],
    renderGrid: jest.fn(),
    setFilterValue: jest.fn(),
    setCrossFilterValue: jest.fn(),
    setCustomizationValue: jest.fn(),
    emitEvent: jest.fn(),
    ...overrides,
  };
}

test('ParameterRenderer publishes defaultValue on mount and updates on text change', () => {
  const setCustomizationValue = jest.fn();
  render(
    <ParameterRenderer
      {...makeWidgetProps({
        props: {
          name: 'regionLabel',
          label: 'Region Label',
          inputType: 'text',
          defaultValue: 'North America',
        },
        setCustomizationValue,
      })}
    />,
  );

  expect(setCustomizationValue).toHaveBeenCalledWith({
    name: 'regionLabel',
    value: 'North America',
  });

  const input = screen.getByDisplayValue('North America');
  fireEvent.change(input, { target: { value: 'EMEA' } });
  expect(setCustomizationValue).toHaveBeenLastCalledWith({
    name: 'regionLabel',
    value: 'EMEA',
  });
});

test('ParameterRenderer publishes numeric changes for number inputType', () => {
  const setCustomizationValue = jest.fn();
  render(
    <ParameterRenderer
      {...makeWidgetProps({
        props: {
          name: 'revenueGoal',
          label: 'Revenue Goal',
          inputType: 'number',
          defaultValue: 1000,
        },
        setCustomizationValue,
      })}
    />,
  );

  expect(setCustomizationValue).toHaveBeenCalledWith({
    name: 'revenueGoal',
    value: 1000,
  });

  const input = screen.getByRole('spinbutton');
  fireEvent.change(input, { target: { value: '2500' } });
  expect(setCustomizationValue).toHaveBeenLastCalledWith({
    name: 'revenueGoal',
    value: 2500,
  });
});

test('ParameterRenderer switch inputType publishes onValue and offValue', () => {
  const setCustomizationValue = jest.fn();
  render(
    <ParameterRenderer
      {...makeWidgetProps({
        props: {
          name: 'showNet',
          label: 'Net Revenue',
          inputType: 'switch',
          defaultValue: 'gross',
          onValue: 'net',
          offValue: 'gross',
        },
        setCustomizationValue,
      })}
    />,
  );

  expect(setCustomizationValue).toHaveBeenCalledWith({
    name: 'showNet',
    value: 'gross',
  });
  const toggle = screen.getByRole('switch', { name: 'Net Revenue' });
  fireEvent.click(toggle);
  expect(setCustomizationValue).toHaveBeenLastCalledWith({
    name: 'showNet',
    value: 'net',
  });
});

test('ParameterRenderer select supports {label, value} options and emits value', async () => {
  const setCustomizationValue = jest.fn();
  render(
    <ParameterRenderer
      {...makeWidgetProps({
        props: {
          name: 'breakdownDim',
          label: 'Breakdown Dimension',
          inputType: 'select',
          defaultValue: 'product_line',
          options: [
            { label: 'Product Line', value: 'product_line' },
            { label: 'Territory', value: 'territory' },
          ],
        },
        setCustomizationValue,
      })}
    />,
  );

  expect(setCustomizationValue).toHaveBeenCalledWith({
    name: 'breakdownDim',
    value: 'product_line',
  });
  expect(screen.getByText('Product Line')).toBeInTheDocument();
  const combo = screen.getByRole('combobox', { name: 'Breakdown Dimension' });
  fireEvent.mouseDown(combo);
  fireEvent.click(await screen.findByText('Territory'));
  expect(setCustomizationValue).toHaveBeenLastCalledWith({
    name: 'breakdownDim',
    value: 'territory',
  });
});
