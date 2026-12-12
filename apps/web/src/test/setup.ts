// Gives every jsdom test an in-memory IndexedDB, so Dexie works in unit tests.
import 'fake-indexeddb/auto';

import { configure } from '@testing-library/react';

// Screen tests wait for Dexie live queries and a debounced replan. In a full parallel
// `pnpm check` run that can take longer than Testing Library's 1 s default, which made
// a few screen tests fail at random. Five seconds stays well under Vitest's test timeout.
configure({ asyncUtilTimeout: 5000 });
