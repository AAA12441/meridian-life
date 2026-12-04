import { render } from 'preact';
import { installViewportFix } from './ui/viewportFix';
import './styles/main.css';
import './styles/world.css';
import './styles/funds.css';
import './styles/dividends.css';
import './styles/life.css';
import { App } from './ui/App';
import { boot, ready } from './ui/store';
import { startAudio } from './audio/bind';

function Root() {
  if (!ready.value) return <div style={{ display: 'grid', placeItems: 'center', minHeight: '100vh', color: '#8a9ab2' }}>世界を準備しています…</div>;
  return <App />;
}

try { if (localStorage.getItem('jinsei.theme') === 'light') document.documentElement.classList.add('light'); } catch { /* noop */ }
render(<Root />, document.getElementById('app')!);
startAudio();
void boot();

installViewportFix();
