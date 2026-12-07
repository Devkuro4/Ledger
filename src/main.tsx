import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import './styles.css';
import './components/polish.css';

const root = document.getElementById('root');
if (root) createRoot(root).render(<App />);

import "./components/mobile-workspace.css";
import "./components/refine.css";
