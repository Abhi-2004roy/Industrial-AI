import { useQuery, useMutation } from '@tanstack/react-query'
import * as analyticsApi from '@/services/api/analytics'

export function useAnalyticsMetrics() {
  return useQuery({
    queryKey: ['analytics-metrics'],
    queryFn: analyticsApi.getMetrics,
  })
}

/**
 * Team Activity feed — the latest 5 actions company-wide. Refetches every 15s
 * so new uploads / logins appear on the dashboard automatically.
 */
export function useRecentActivity() {
  return useQuery({
    queryKey: ['recent-activity'],
    queryFn: analyticsApi.getRecentActivity,
    refetchInterval: 15000,
  })
}

export function useAnalyzeDocument() {
  return useMutation({
    mutationFn: analyticsApi.analyzeDocument,
  })
}
