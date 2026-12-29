import { HelpPreview } from "./components/HelpPreview";
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

import { demoRole } from './lib/supabaseClient';
import { activateDemoRole } from './lib/cunyAuth';

if (demoRole) activateDemoRole(demoRole);

createRoot(document.getElementById('root')!).render(<>
  <App />
  {demoRole && <aside className="fixed bottom-20 right-3 z-[99999] rounded-xl bg-slate-900 text-white shadow-lg px-4 py-3 text-sm">
    <HelpPreview />Demo · Sample data only
    <a className="ml-3 underline font-bold text-amber-300" href="./#cuny-login">Exit demo</a>
  </aside>}
</>);
