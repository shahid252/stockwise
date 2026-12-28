import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api-client';
import type { Panel, StepStatus } from './guide-state';
import type { StepId } from './steps';

export interface GuideData {
  panel: Panel;
  activeStep: StepId | null;
  steps: StepStatus[];
  doneCount: number;
  total: number;
}

export interface GuideChange {
  panel?: Panel;
  activeStep?: StepId | null;
  markDone?: StepId;
  unmarkDone?: StepId;
}

export const GUIDE_KEY = ['setup-guide'] as const;

export function useGuideQuery(enabled: boolean) {
  return useQuery({
    queryKey: GUIDE_KEY,
    queryFn: () => api.get<GuideData>('/setup-guide'),
    enabled,
    staleTime: 0,
  });
}

export function saveGuide(change: GuideChange) {
  return api.patch<GuideData>('/setup-guide', change);
}
