import '@brewday/ui/globals.css';
import './app/fonts.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './app/App';
import { followSystemColorScheme } from './app/colorScheme';
import { startPwa } from './app/pwa/start';

followSystemColorScheme();
const update = startPwa();

const container = document.getElementById('root');
if (!container) throw new Error('Missing #root element');

createRoot(container).render(
  <StrictMode>
    <App update={update} />
  </StrictMode>,
);
