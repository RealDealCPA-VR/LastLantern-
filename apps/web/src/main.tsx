import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource-variable/fraunces';
import '@fontsource-variable/inter';
import './styles/base.css';
import './styles/scene.css';
import './styles/screens.css';
import './styles/match.css';
import { App } from './App';
import { connect } from './net/client';
import { useStore } from './store';

// Invite links look like /r/CODE#secret — the secret stays in the fragment so it never reaches server logs.
const m = /^\/r\/([A-Za-z0-9]{6})\/?$/.exec(location.pathname);
if (m) {
  const secret = location.hash.replace(/^#/, '');
  useStore.setState({ pendingInvite: { code: m[1]!.toUpperCase(), secret } });
  history.replaceState(null, '', '/');
}

connect();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
