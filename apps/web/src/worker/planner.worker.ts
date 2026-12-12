/**
 * The planner Web Worker (wave 3 brief section 2). It runs core.plan off the main thread
 * so a long plan never blocks scrolling. The data layer starts it lazily from runPlan in
 * src/data/planner.ts and talks to it through Comlink. Input and result are plain objects
 * (structured clone), so nothing but data crosses the boundary.
 */
import { expose } from 'comlink';

import { plannerWorkerApi } from './api';

expose(plannerWorkerApi);
