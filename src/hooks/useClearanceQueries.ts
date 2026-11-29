import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  clearanceApi,
  type CreateRequestPayload,
  type OfficerDecisionPayload,
  type ResubmitStepPayload,
} from '../lib/api';
import { supabase } from '../lib/supabase';
import type { ClearanceRequest, OfficerQueueItem } from '../types/clearance';

export const QUERY_KEYS = {
  studentRequests: (studentId: string) => ['studentRequests', studentId] as const,
  officerQueue: (officeCode?: string) => ['officerQueue', officeCode ?? 'ALL'] as const,
  notifications: ['notifications'] as const,
  adminAnalytics: ['adminAnalytics'] as const,
  auditLogs: ['auditLogs'] as const,
  activityLogs: (officeCode?: string) => ['activityLogs', officeCode ?? 'ALL'] as const,
  certificates: ['certificates'] as const,
  usersDirectory: ['usersDirectory'] as const,
  announcements: ['announcements'] as const,
};

/**
 * Real-time updates via Supabase Realtime (postgres_changes) + BroadcastChannel
 * with a 30-second polling fallback on weak 3G connections.
 */
export function useClearanceRealtimeSync(enabled: boolean) {
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!enabled) return;

    let ch: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      ch = new BroadcastChannel('mwu_scms_events');
      ch.onmessage = () => {
        queryClient.invalidateQueries();
      };
    }

    const sbChannel = supabase
      ? supabase
          .channel('mwu-clearance-live')
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'clearance_steps' },
            () => queryClient.invalidateQueries()
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'clearance_requests' },
            () => queryClient.invalidateQueries()
          )
          .on(
            'postgres_changes',
            { event: '*', schema: 'public', table: 'notifications' },
            () => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.notifications })
          )
          .subscribe()
      : null;

    // 30s weak-connection polling fallback
    const poll = window.setInterval(() => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['studentRequests'] });
      queryClient.invalidateQueries({ queryKey: ['officerQueue'] });
    }, 30_000);

    return () => {
      ch?.close();
      if (sbChannel && supabase) {
        supabase.removeChannel(sbChannel);
      }
      window.clearInterval(poll);
    };
  }, [enabled, queryClient]);
}

export function useStudentRequests(studentId: string) {
  return useQuery({
    queryKey: QUERY_KEYS.studentRequests(studentId),
    queryFn: () => clearanceApi.getStudentRequests(studentId),
    staleTime: 15_000,
    retry: 2,
  });
}

export function useNotificationsQuery() {
  return useQuery({
    queryKey: QUERY_KEYS.notifications,
    queryFn: () => clearanceApi.getNotifications(),
    staleTime: 10_000,
  });
}

export function useCreateRequestMutation(studentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: CreateRequestPayload) => clearanceApi.createClearanceRequest(payload),
    onSuccess: (created) => {
      qc.setQueryData<ClearanceRequest[]>(
        QUERY_KEYS.studentRequests(studentId),
        (old) => (old ? [created, ...old] : [created])
      );
      qc.invalidateQueries({ queryKey: QUERY_KEYS.notifications });
    },
  });
}

export function useResubmitStepMutation(studentId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: ResubmitStepPayload) => clearanceApi.resubmitStep(payload),
    onSuccess: (updated) => {
      qc.setQueryData<ClearanceRequest[]>(
        QUERY_KEYS.studentRequests(studentId),
        (old) => old?.map((r) => (r.id === updated.id ? updated : r)) ?? [updated]
      );
    },
  });
}

export function useOfficerQueueQuery(officeCode?: string) {
  return useQuery({
    queryKey: QUERY_KEYS.officerQueue(officeCode),
    queryFn: () => clearanceApi.getOfficerQueue(officeCode),
    staleTime: 10_000,
    retry: 2,
  });
}

export function useOfficerDecisionMutation(officeCode?: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: OfficerDecisionPayload) => clearanceApi.decideOfficerStep(payload),
    onMutate: async (payload) => {
      const key = QUERY_KEYS.officerQueue(officeCode);
      await qc.cancelQueries({ queryKey: key });
      const previous = qc.getQueryData<OfficerQueueItem[]>(key);

      // Optimistic update for instant UI responsiveness
      if (previous) {
        qc.setQueryData<OfficerQueueItem[]>(
          key,
          previous.map((item) =>
            item.step.id === payload.stepId
              ? {
                  ...item,
                  step: {
                    ...item.step,
                    status: payload.decision,
                    reviewerName: payload.reviewerName,
                    comment: payload.reason || 'Cleared with zero obligations.',
                    reviewedAt: new Date().toISOString(),
                  },
                }
              : item
          )
        );
      }
      return { previous };
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) {
        qc.setQueryData(QUERY_KEYS.officerQueue(officeCode), ctx.previous);
      }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEYS.officerQueue(officeCode) });
      qc.invalidateQueries({ queryKey: QUERY_KEYS.auditLogs });
      qc.invalidateQueries({ queryKey: ['activityLogs'] });
      qc.invalidateQueries({ queryKey: QUERY_KEYS.adminAnalytics });
    },
  });
}
