import { HelpPreview } from "./components/HelpPreview";
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

import { demoRole } from './lib/supabaseClient';
import { activateDemoRole } from './lib/cunyAuth';

if (demoRole) activateDemoRole(demoRole);

createRoot(document.getElementById('root')!).render(<>
  <App />
  {demoRole && <aside className={`fixed bottom-4 left-3 max-w-[46vw] z-[99990] rounded-xl bg-slate-900 text-white shadow-lg px-4 py-3 text-sm ${demoRole==='MEMBER'?'':'hidden sm:block'}`}>
    Demo · Sample data only
    <a className="ml-3 underline font-bold text-amber-300" href="./#cuny-login">Exit demo</a>
  </aside>}
  {demoRole && <HelpPreview />}
</>);
