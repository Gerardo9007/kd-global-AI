export interface Pagination {
  page: number
  limit: number
  total: number
  total_pages: number
}

export interface MetaInfo {
  timestamp: string
  cached_at?: string
  request_id: string
}

export interface SingleResponse<T> {
  data: T
  meta: MetaInfo
}

export interface ListResponse<T> {
  data: T[]
  pagination: Pagination
  meta: MetaInfo
}

export interface ApiError {
  error: {
    code: string
    message: string
    details?: { field: string; code: string; message: string }[]
  }
  meta: MetaInfo
}

export interface AlarmEvent {
  id: number
  type: 'critical' | 'warning'
  equipment: string
  lot?: string
  message: string
  time: string
  acked: boolean
}

export interface WsEvent<P = unknown> {
  type: string
  payload: P
  server_time: string
}
