import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/lib/api/client'

// ── Types ──────────────────────────────────────────────────────────────────────

export interface QueryRequest {
  query: string
  module_filter?: string[]
  lot_filter?: string
  session_id?: string
}

export interface QuerySource {
  module: string
  record_id: string
  excerpt: string
}

export interface QueryResponse {
  query_id: string
  answer: string
  sources: QuerySource[]
  confidence_score: number
  suggested_actions: string[]
  module_context: string[]
  created_at: string
}

export interface AnalysisResult {
  id: string
  severity: 'critical' | 'warning' | 'info'
  title: string
  description: string
  related_module: string
  chart_data?: Record<string, unknown> | null
  created_at: string
}

export interface DecisionItem {
  id: string
  subject: string
  reasoning: string
  recommendation: string
  confidence_score: number
  related_lot?: string | null
  created_at: string
}

export interface SuggestedAction {
  action: string
  expected_impact: string
}

export interface RecommendationItem {
  id: string
  type: string
  priority: 'high' | 'medium' | 'low'
  title: string
  description: string
  related_module: string
  suggested_actions: SuggestedAction[]
  status: 'pending' | 'applied' | 'dismissed'
}

export interface QueryHistoryItem {
  id: string
  query_text: string
  response_text: string
  confidence_score: number
  feedback: 'up' | 'down' | null
  module_context: string[]
  sources: QuerySource[]
  created_at: string
}

export interface HistoryListResponse {
  items: QueryHistoryItem[]
  total: number
  page: number
  size: number
}

export interface AnalysisListResponse {
  items: AnalysisResult[]
  total: number
}

export interface DecisionListResponse {
  items: DecisionItem[]
  total: number
}

export interface RecommendationListResponse {
  items: RecommendationItem[]
  total: number
}

// ── API functions ──────────────────────────────────────────────────────────────

export const aiAgentApi = {
  query: (body: QueryRequest): Promise<QueryResponse> =>
    apiClient.post('/ai-agent/query', body),

  getAnalysis: (): Promise<AnalysisListResponse> =>
    apiClient.get('/ai-agent/analysis'),

  getDecisions: (): Promise<DecisionListResponse> =>
    apiClient.get('/ai-agent/decisions'),

  getRecommendations: (): Promise<RecommendationListResponse> =>
    apiClient.get('/ai-agent/recommendations'),

  getHistory: (params?: { page?: number; size?: number }): Promise<HistoryListResponse> =>
    apiClient.get('/ai-agent/history', { params }),

  submitFeedback: (queryId: string, feedback: 'up' | 'down'): Promise<{ status: string }> =>
    apiClient.post(`/ai-agent/history/${queryId}/feedback`, { feedback }),
}

// ── React Query hooks ──────────────────────────────────────────────────────────

export function useAIAnalysis() {
  return useQuery({
    queryKey: ['ai-analysis'],
    queryFn: aiAgentApi.getAnalysis,
    staleTime: 2 * 60 * 1000,
  })
}

export function useAIDecisions() {
  return useQuery({
    queryKey: ['ai-decisions'],
    queryFn: aiAgentApi.getDecisions,
    staleTime: 2 * 60 * 1000,
  })
}

export function useAIRecommendations() {
  return useQuery({
    queryKey: ['ai-recommendations'],
    queryFn: aiAgentApi.getRecommendations,
    staleTime: 2 * 60 * 1000,
  })
}

export function useQueryHistory(page = 1, size = 20) {
  return useQuery({
    queryKey: ['ai-query-history', page, size],
    queryFn: () => aiAgentApi.getHistory({ page, size }),
    staleTime: 1 * 60 * 1000,
  })
}

export function useAIQuery() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: aiAgentApi.query,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ai-query-history'] })
    },
  })
}

export function useSubmitFeedback() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ queryId, feedback }: { queryId: string; feedback: 'up' | 'down' }) =>
      aiAgentApi.submitFeedback(queryId, feedback),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['ai-query-history'] })
    },
  })
}
