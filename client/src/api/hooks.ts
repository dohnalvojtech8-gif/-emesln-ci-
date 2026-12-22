import { useQuery } from '@tanstack/react-query';
import { api } from './client';
import type { AuditItem, Member, MemberProfile, Paged } from './types';

export const qk = {
  me: ['me'] as const,
  members: ['members'] as const,
  member: (id: string) => ['members', id] as const,
  audit: (params: Record<string, unknown>) => ['audit', params] as const,
};

export function useMembers() {
  return useQuery({
    queryKey: qk.members,
    queryFn: () => api.get<{ members: Member[] }>('/members').then((r) => r.members),
    staleTime: 60_000,
  });
}

export function useMemberProfile(id: string) {
  return useQuery({
    queryKey: qk.member(id),
    queryFn: () => api.get<{ profile: MemberProfile }>(`/members/${id}`).then((r) => r.profile),
  });
}

export function useAudit(params: { page?: number; limit?: number; scope?: 'all' | 'shared' | 'private' }) {
  const search = new URLSearchParams(Object.entries(params).map(([k, v]) => [k, String(v)]));
  return useQuery({
    queryKey: qk.audit(params),
    queryFn: () => api.get<Paged<AuditItem>>(`/audit?${search.toString()}`),
    placeholderData: (prev) => prev,
  });
}
