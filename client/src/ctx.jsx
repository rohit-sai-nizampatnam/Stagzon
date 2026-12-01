import React, { createContext, useContext } from 'react';

export const AuthCtx = createContext(null);
export const useAuth = () => useContext(AuthCtx);
export const RouterCtx = createContext({ path: '/', go: () => {} });
export const useRouter = () => useContext(RouterCtx);
export function Link({ to, children, className }) {
  const { go } = useRouter();
  return <a href={to} className={className} onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); go(to); }}>{children}</a>;
}
export const ROLE_LABEL = { admin: 'ERP Administrator', principal: 'Vice-Chancellor', hod: 'Dean / Principal', faculty: 'Faculty', examcell: 'Controller of Examinations', accounts: 'Finance Office', warden: 'Hostel Warden', tpo: 'Training & Placement', student: 'Student', parent: 'Parent' };
export const isStudentSide = (role) => role === 'student' || role === 'parent';
