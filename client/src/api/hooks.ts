import { useQuery } from '@tanstack/react-query';
import { ApiError, unwrap } from './client';
import { displayName } from '../lib/format';
import { signedUrls } from './storage';
import { supabase } from './supabase';
import type { Accent, AuditItem, Invitation, Member, MemberProfile, Paged, ProfileSection } from './types';

export const qk = {
  me: ['me'] as const,
  members: ['members'] as const,
  member: (id: string) => ['members', id] as const,
  invitations: ['invitations'] as const,
  audit: (params: Record<string, unknown>) => ['audit', params] as const,
};

async function loadMembers(): Promise<Member[]> {
  const rows = await unwrap(supabase.from('household_members').select('user_id, role, joined_at').order('joined_at').order('user_id'));
  const profiles = await unwrap(
    supabase.from('profiles').select('id, first_name, last_name, nickname, accent, avatar_path').in(
      'id',
      rows.map((r) => r.user_id),
    ),
  );
  const urls = await signedUrls('avatars', profiles.map((p) => p.avatar_path));
  const byId = new Map(profiles.map((p) => [p.id, p]));
  return rows.flatMap((r) => {
    const p = byId.get(r.user_id);
    if (!p) return [];
    return {
      id: p.id,
      firstName: p.first_name,
      lastName: p.last_name,
      nickname: p.nickname,
      accent: p.accent as Accent,
      avatarUrl: (p.avatar_path && urls.get(p.avatar_path)) || null,
      role: r.role,
      joinedAt: r.joined_at,
    };
  });
}

export function useMembers() {
  return useQuery({ queryKey: qk.members, queryFn: loadMembers, staleTime: 60_000 });
}

/** Jméno člena podle id; kdo už v domácnosti není, je „Bývalý člen“. */
export function useMemberName() {
  const { data } = useMembers();
  const byId = new Map(data?.map((m) => [m.id, displayName(m)]));
  return (id: string | null | undefined) => (id && byId.get(id)) || (data ? 'Bývalý člen' : '…');
}

export function useMemberProfile(id: string, ownId: string) {
  return useQuery({
    queryKey: qk.member(id),
    queryFn: async (): Promise<MemberProfile> => {
      const member = (await loadMembers()).find((m) => m.id === id);
      if (!member) throw new ApiError(404, 'NOT_FOUND', 'Tento člen v domácnosti není.');
      const [sections, details] = await Promise.all([
        unwrap(supabase.rpc('visible_sections', { p_member: id })),
        unwrap(supabase.from('profile_details').select('bio').eq('user_id', id)),
      ]);
      return {
        ...member,
        isSelf: id === ownId,
        visibleSections: sections as ProfileSection[],
        overview: details[0] ? { bio: details[0].bio } : null,
      };
    },
  });
}

/** Titulní fotka domácnosti na hlavní stránce. */
export const useCover = () =>
  useQuery({
    queryKey: ['cover'],
    staleTime: 60_000,
    queryFn: async () => {
      const [row] = await unwrap(supabase.from('households').select('cover_path'));
      const path = row?.cover_path ?? null;
      return { path, url: (path && (await signedUrls('household', [path])).get(path)) || null };
    },
  });

/** Otevřené pozvánky; databáze je vydá jen správci. */
export function useInvitations(enabled: boolean) {
  return useQuery({
    queryKey: qk.invitations,
    enabled,
    queryFn: async (): Promise<Invitation[]> => {
      const rows = await unwrap(
        supabase
          .from('invitations')
          .select('id, email, role, created_at, expires_at')
          .is('accepted_at', null)
          .is('revoked_at', null)
          .gt('expires_at', new Date().toISOString())
          .order('created_at', { ascending: false }),
      );
      return rows.map((r) => ({ id: r.id, email: r.email, role: r.role, createdAt: r.created_at, expiresAt: r.expires_at }));
    },
  });
}

export function useAudit({ page = 1, limit = 25, scope = 'all', entityId }: { page?: number; limit?: number; scope?: 'all' | 'shared' | 'private'; entityId?: string }) {
  return useQuery({
    queryKey: qk.audit({ page, limit, scope, entityId }),
    placeholderData: (prev: Paged<AuditItem> | undefined) => prev,
    queryFn: async (): Promise<Paged<AuditItem>> => {
      let query = supabase
        .from('audit_log')
        .select('event_id, user_id, at, operation, entity_type, entity_id, scope, summary, before, after', { count: 'exact' })
        .order('id', { ascending: false })
        .range((page - 1) * limit, page * limit - 1);
      if (scope !== 'all') query = query.eq('scope', scope);
      if (entityId) query = query.eq('entity_id', entityId);
      const res = await query;
      const rows = await unwrap(Promise.resolve(res));
      return {
        page,
        limit,
        total: res.count ?? 0,
        items: rows.map((r) => ({
          eventId: r.event_id,
          userId: r.user_id,
          at: r.at,
          operation: r.operation,
          entityType: r.entity_type,
          entityId: r.entity_id,
          scope: r.scope as AuditItem['scope'],
          summary: r.summary,
          before: r.before,
          after: r.after,
        })),
      };
    },
  });
}
