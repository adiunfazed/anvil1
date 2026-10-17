import ReactDOM from 'react-dom/client';
import './index.css';
import { App } from './App';
import { initSync } from './store/sync';

initSync();
ReactDOM.createRoot(document.getElementById('root')!).render(<App />);
