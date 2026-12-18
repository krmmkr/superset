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
import type { ScopeValues } from './CanvasGrid';

const EMPTY: ScopeValues = {
  filter: {},
  crossFilter: {},
  customization: {},
};

/**
 * Initial filter and customization values hydrated from `?canvas_filters=...`
 * in the URL. Filter renderers prefer these over their `default*` props on
 * first mount so shared filtered links preserve the exact shared state.
 */
export const CanvasInitialFiltersContext = createContext<ScopeValues>(EMPTY);
