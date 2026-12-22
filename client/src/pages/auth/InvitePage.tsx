import { useEffect } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { parseInvite, pendingInvite } from '../../api/household';
import { useAuth } from '../../auth/AuthContext';
import { useToast } from '../../hooks/useToast';

/** Odkaz z pozvánky: kód si zapamatuje a pokračuje přihlášením nebo připojením k domácnosti. */
export function InvitePage() {
  const token = parseInvite(useParams().token ?? '');
  const { user } = useAuth();
  const toast = useToast();
  const member = !!user?.household;
  if (token && !member) pendingInvite.set(token);
  useEffect(() => {
    if (member) toast('Do domácnosti už patříš, pozvánka není potřeba.');
    else if (!token) toast('Odkaz s pozvánkou není úplný. Požádej o nový.', 'error');
  }, [member, token, toast]);
  return <Navigate to="/" replace />;
}
