/**
 * Public face of the data layer: hooks, commands and the planner. Features import from here only.
 * The core is injected here; tests build their own with createDataHooks / createDataCommands /
 * createPlannerService and a fake CoreApi.
 */
import { core } from '../core';
import { createDataCommands } from './commands';
import { db } from './db';
import { createDataHooks } from './hooks';
import { createPlannerService } from './planner';

export const planner = createPlannerService(core, db);
export const dataHooks = createDataHooks({ db, core });
export const dataCommands = createDataCommands({ db, core, planner });

export const data = { ...dataHooks, ...dataCommands };

export { DataValidationError, RecordNotFoundError } from './errors';
