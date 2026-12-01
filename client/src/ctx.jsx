import React, { createContext, useContext } from 'react';

export const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);
export const RouterCtx = createContext({ path: '/', go: () => {} });
export const useRouter = () => useContext(RouterCtx);
export function Link({ to, children, className }) {
  const { go } = useRouter();
  return <a href={to} className={className} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); go(to); }}>{children}</a>;
}
export const ROLE_LABEL = { admin: 'Administrator', principal: 'Principal / Dean', hod: 'Head of Department', faculty: 'Faculty', examcell: 'Examination Cell', accounts: 'Accounts', warden: 'Hostel Warden', tpo: 'Placement Officer', student: 'Student', parent: 'Parent' };
export const isStudentSide = (role) => role === 'student' || role === 'parent';
