import React, { lazy, Suspense } from 'react';
import { containModalFocus } from '../lib/containModalFocus';

type AdminProps = React.ComponentProps<typeof import('./AdminPortalView').AdminPortalView> & { onExitToStudentView: () => void };
type LeaderProps = React.ComponentProps<typeof import('./ClubLeaderWorkspaceModal').ClubLeaderWorkspaceModal>;

function PortalNotice({ name, modal, onClose, failed = false }: {
  name: string;
  modal?: boolean;
  onClose: () => void;
  failed?: boolean;
}) {
  const message = (
    <div className="mx-auto max-w-md rounded-2xl bg-white p-6 text-center text-slate-900 shadow-sm">
      {failed ? (
        <>
          <p role="alert">Couldn’t load the {name}. Check your connection and reload to try again.</p>
          <button type="button" className="mt-4 rounded-xl bg-[#0033A1] px-4 py-3 text-white"
            onClick={() => window.location.reload()}>Reload page</button>
        </>
      ) : <p role="status">Loading the {name}…</p>}
      <button type="button" onClick={onClose} className="mt-4 px-4 py-3 text-blue-800 underline">
        {modal ? 'Close' : 'Back to student view'}
      </button>
    </div>
  );
  return modal ? (
    <div role="dialog" aria-modal="true" aria-label={name} ref={containModalFocus}
      className="fixed inset-0 z-50 grid place-items-center bg-slate-950/70 p-4"
      onKeyDown={event => { if (event.key === 'Escape') onClose(); }}>
      {message}
    </div>
  ) : <main id="main-content" className="p-6">{message}</main>;
}

// Only handle download failures here. A reload also refreshes stale chunk URLs after a deployment.
const Admin = lazy(() => import('./AdminPortalView')
  .then(module => ({ default: module.AdminPortalView }))
  .catch(() => ({ default: (props: AdminProps) =>
    <PortalNotice failed name="admin portal" onClose={props.onExitToStudentView} /> })));

const Leader = lazy(() => import('./ClubLeaderWorkspaceModal')
  .then(module => ({ default: module.ClubLeaderWorkspaceModal }))
  .catch(() => ({ default: (props: LeaderProps) => props.isOpen ?
    <PortalNotice failed name="club leader workspace" modal={!props.isPageMode} onClose={props.onClose} /> : null })));

export function AdminPortalView(props: AdminProps) {
  return (
    <Suspense fallback={<PortalNotice name="admin portal" onClose={props.onExitToStudentView} />}>
      <Admin {...props} />
    </Suspense>
  );
}

export function ClubLeaderWorkspaceModal(props: LeaderProps) {
  return (
    <Suspense fallback={props.isOpen ?
      <PortalNotice name="club leader workspace" modal={!props.isPageMode} onClose={props.onClose} /> : null}>
      <Leader {...props} />
    </Suspense>
  );
}
