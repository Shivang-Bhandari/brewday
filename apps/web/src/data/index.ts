/** Public face of the data layer: hooks, commands and the planner. Features import from here only. */
import { core } from '../core';
import { dataCommands } from './commands';
import { db } from './db';
import { dataHooks } from './hooks';
import { createPlannerService } from './planner';

export { dataHooks } from './hooks';
export { dataCommands } from './commands';

export const data = { ...dataHooks, ...dataCommands };
export const planner = createPlannerService(core, db);
