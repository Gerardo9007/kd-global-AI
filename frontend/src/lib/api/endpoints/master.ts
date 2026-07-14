import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { apiClient } from '@/lib/api/client'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface LookupItem {
  id: string
  code: string
  name: string
}

export interface LookupResponse {
  type: string
  items: LookupItem[]
}

export interface Customer {
  id: string
  code: string
  name: string
  type: 'client' | 'supplier'
  bizno: string | null
  contact_name: string | null
  contact_phone: string | null
  payment_terms: string | null
  is_active: boolean
  created_at: string
}

export interface CustomerCreate {
  code: string
  name: string
  type: 'client' | 'supplier'
  bizno?: string
  contact_name?: string
  contact_phone?: string
  payment_terms?: string
}

export interface CustomerUpdate extends Partial<CustomerCreate> {
  is_active?: boolean
}

export interface Product {
  id: string
  code: string
  name: string
  material: string | null
  thickness: number | null
  capacity: number | null
  unit: string
  cost: number | null
  is_active: boolean
  created_at: string
}

export interface ProductCreate {
  code: string
  name: string
  material?: string
  thickness?: number
  capacity?: number
  unit?: string
  cost?: number
}

export interface ProductUpdate extends Partial<ProductCreate> {
  is_active?: boolean
}

export interface Process {
  id: string
  code: string
  name: string
  sequence: number
  cycle_time_sec: number | null
  equipment_code: string | null
  is_active: boolean
  created_at: string
}

export interface ProcessCreate {
  code: string
  name: string
  sequence: number
  cycle_time_sec?: number
  equipment_code?: string
}

export interface ProcessUpdate extends Partial<ProcessCreate> {
  is_active?: boolean
}

export interface EquipmentMaster {
  id: string
  code: string
  name: string
  process_code: string | null
  plc_ip: string | null
  status: string
  is_active: boolean
  created_at: string
}

export interface EquipmentMasterCreate {
  code: string
  name: string
  process_code?: string
  plc_ip?: string
  status?: string
}

export interface EquipmentMasterUpdate extends Partial<EquipmentMasterCreate> {
  is_active?: boolean
}

export interface WorkStandardStep {
  seq: number
  title: string
  description: string
  condition?: string | null
}

export interface WorkStandard {
  id: string
  process_code: string
  version: string
  title: string | null
  steps: WorkStandardStep[] | null
  is_current: boolean
  is_active: boolean
  created_by: string | null
  created_at: string
}

export interface WorkStandardCreate {
  process_code: string
  version: string
  title: string
  steps: WorkStandardStep[]
}

export interface WorkStandardUpdate {
  title?: string
  steps?: WorkStandardStep[]
  is_active?: boolean
}

export interface QualityCriterion {
  item: string
  min: number | null
  max: number | null
  unit: string
  method: string
}

export interface QualityStandard {
  id: string
  target_type: 'product' | 'process' | null
  target_code: string
  version: string
  criteria: QualityCriterion[] | null
  is_current: boolean
  is_active: boolean
  created_by: string | null
  created_at: string
}

export interface QualityStandardCreate {
  target_type?: 'product' | 'process'
  target_code: string
  version: string
  criteria?: QualityCriterion[]
}

export interface QualityStandardUpdate {
  target_type?: string
  criteria?: QualityCriterion[]
  is_active?: boolean
}

export interface ListResponse<T> {
  items: T[]
  total: number
  page: number
  size: number
}

// ─── API functions ────────────────────────────────────────────────────────────

export const masterApi = {
  // Lookup
  lookup: (type: string, q?: string) =>
    apiClient.get<LookupResponse>('/master/lookup', { params: { type, q } }),

  // Customers
  listCustomers: (params?: { q?: string; type?: string; is_active?: boolean; page?: number; size?: number }) =>
    apiClient.get<ListResponse<Customer>>('/master/customers', { params }),
  getCustomer: (id: string) =>
    apiClient.get<Customer>(`/master/customers/${id}`),
  createCustomer: (data: CustomerCreate) =>
    apiClient.post<Customer>('/master/customers', data),
  updateCustomer: (id: string, data: CustomerUpdate) =>
    apiClient.put<Customer>(`/master/customers/${id}`, data),

  // Products
  listProducts: (params?: { q?: string; is_active?: boolean; page?: number; size?: number }) =>
    apiClient.get<ListResponse<Product>>('/master/products', { params }),
  getProduct: (id: string) =>
    apiClient.get<Product>(`/master/products/${id}`),
  createProduct: (data: ProductCreate) =>
    apiClient.post<Product>('/master/products', data),
  updateProduct: (id: string, data: ProductUpdate) =>
    apiClient.put<Product>(`/master/products/${id}`, data),

  // Processes
  listProcesses: (params?: { q?: string; is_active?: boolean; page?: number; size?: number }) =>
    apiClient.get<ListResponse<Process>>('/master/processes', { params }),
  getProcess: (id: string) =>
    apiClient.get<Process>(`/master/processes/${id}`),
  createProcess: (data: ProcessCreate) =>
    apiClient.post<Process>('/master/processes', data),
  updateProcess: (id: string, data: ProcessUpdate) =>
    apiClient.put<Process>(`/master/processes/${id}`, data),

  // Equipment Master
  listEquipment: (params?: { q?: string; process_code?: string; is_active?: boolean; page?: number; size?: number }) =>
    apiClient.get<ListResponse<EquipmentMaster>>('/master/equipment', { params }),
  getEquipment: (id: string) =>
    apiClient.get<EquipmentMaster>(`/master/equipment/${id}`),
  createEquipment: (data: EquipmentMasterCreate) =>
    apiClient.post<EquipmentMaster>('/master/equipment', data),
  updateEquipment: (id: string, data: EquipmentMasterUpdate) =>
    apiClient.put<EquipmentMaster>(`/master/equipment/${id}`, data),

  // Work Standards
  listWorkStandards: (params?: { process_code?: string; is_current?: boolean; is_active?: boolean; page?: number; size?: number }) =>
    apiClient.get<ListResponse<WorkStandard>>('/master/work-standards', { params }),
  getWorkStandard: (id: string) =>
    apiClient.get<WorkStandard>(`/master/work-standards/${id}`),
  createWorkStandard: (data: WorkStandardCreate) =>
    apiClient.post<WorkStandard>('/master/work-standards', data),
  updateWorkStandard: (id: string, data: WorkStandardUpdate) =>
    apiClient.put<WorkStandard>(`/master/work-standards/${id}`, data),
  setCurrentWorkStandard: (id: string) =>
    apiClient.post<{ status: string; current_version: string }>(`/master/work-standards/${id}/set-current`),

  // Quality Standards
  listQualityStandards: (params?: { target_code?: string; target_type?: string; is_current?: boolean; is_active?: boolean; page?: number; size?: number }) =>
    apiClient.get<ListResponse<QualityStandard>>('/master/quality-standards', { params }),
  getQualityStandard: (id: string) =>
    apiClient.get<QualityStandard>(`/master/quality-standards/${id}`),
  createQualityStandard: (data: QualityStandardCreate) =>
    apiClient.post<QualityStandard>('/master/quality-standards', data),
  updateQualityStandard: (id: string, data: QualityStandardUpdate) =>
    apiClient.put<QualityStandard>(`/master/quality-standards/${id}`, data),
  setCurrentQualityStandard: (id: string) =>
    apiClient.post<{ status: string; current_version: string }>(`/master/quality-standards/${id}/set-current`),
}

// ─── Query Keys ───────────────────────────────────────────────────────────────

export const masterKeys = {
  all: ['master'] as const,
  lookup: (type: string, q?: string) => ['master', 'lookup', type, q] as const,
  customers: (params?: object) => ['master', 'customers', params] as const,
  customer: (id: string) => ['master', 'customers', id] as const,
  products: (params?: object) => ['master', 'products', params] as const,
  product: (id: string) => ['master', 'products', id] as const,
  processes: (params?: object) => ['master', 'processes', params] as const,
  process: (id: string) => ['master', 'processes', id] as const,
  equipment: (params?: object) => ['master', 'equipment', params] as const,
  equipmentItem: (id: string) => ['master', 'equipment', id] as const,
  workStandards: (params?: object) => ['master', 'work-standards', params] as const,
  workStandard: (id: string) => ['master', 'work-standards', id] as const,
  qualityStandards: (params?: object) => ['master', 'quality-standards', params] as const,
  qualityStandard: (id: string) => ['master', 'quality-standards', id] as const,
}

// ─── React Query Hooks ────────────────────────────────────────────────────────

const MASTER_STALE = 10 * 60 * 1000  // 10분

export function useLookup(type: string, q?: string) {
  return useQuery({
    queryKey: masterKeys.lookup(type, q),
    queryFn: () => masterApi.lookup(type, q).then(r => r.data),
    staleTime: MASTER_STALE,
    enabled: !!type,
  })
}

// Customers
export function useCustomers(params?: Parameters<typeof masterApi.listCustomers>[0]) {
  return useQuery({
    queryKey: masterKeys.customers(params),
    queryFn: () => masterApi.listCustomers(params).then(r => r.data),
    staleTime: MASTER_STALE,
  })
}

export function useCreateCustomer() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: CustomerCreate) => masterApi.createCustomer(data).then(r => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['master', 'customers'] }),
  })
}

export function useUpdateCustomer() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: CustomerUpdate }) =>
      masterApi.updateCustomer(id, data).then(r => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['master', 'customers'] }),
  })
}

// Products
export function useProducts(params?: Parameters<typeof masterApi.listProducts>[0]) {
  return useQuery({
    queryKey: masterKeys.products(params),
    queryFn: () => masterApi.listProducts(params).then(r => r.data),
    staleTime: MASTER_STALE,
  })
}

export function useCreateProduct() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: ProductCreate) => masterApi.createProduct(data).then(r => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['master', 'products'] }),
  })
}

export function useUpdateProduct() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: ProductUpdate }) =>
      masterApi.updateProduct(id, data).then(r => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['master', 'products'] }),
  })
}

// Processes
export function useProcesses(params?: Parameters<typeof masterApi.listProcesses>[0]) {
  return useQuery({
    queryKey: masterKeys.processes(params),
    queryFn: () => masterApi.listProcesses(params).then(r => r.data),
    staleTime: MASTER_STALE,
  })
}

export function useCreateProcess() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: ProcessCreate) => masterApi.createProcess(data).then(r => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['master', 'processes'] }),
  })
}

export function useUpdateProcess() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: ProcessUpdate }) =>
      masterApi.updateProcess(id, data).then(r => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['master', 'processes'] }),
  })
}

// Equipment
export function useEquipmentMaster(params?: Parameters<typeof masterApi.listEquipment>[0]) {
  return useQuery({
    queryKey: masterKeys.equipment(params),
    queryFn: () => masterApi.listEquipment(params).then(r => r.data),
    staleTime: MASTER_STALE,
  })
}

export function useCreateEquipmentMaster() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: EquipmentMasterCreate) => masterApi.createEquipment(data).then(r => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['master', 'equipment'] }),
  })
}

export function useUpdateEquipmentMaster() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: EquipmentMasterUpdate }) =>
      masterApi.updateEquipment(id, data).then(r => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['master', 'equipment'] }),
  })
}

// Work Standards
export function useWorkStandards(params?: Parameters<typeof masterApi.listWorkStandards>[0]) {
  return useQuery({
    queryKey: masterKeys.workStandards(params),
    queryFn: () => masterApi.listWorkStandards(params).then(r => r.data),
    staleTime: MASTER_STALE,
  })
}

export function useCreateWorkStandard() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: WorkStandardCreate) => masterApi.createWorkStandard(data).then(r => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['master', 'work-standards'] }),
  })
}

export function useUpdateWorkStandard() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: WorkStandardUpdate }) =>
      masterApi.updateWorkStandard(id, data).then(r => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['master', 'work-standards'] }),
  })
}

export function useSetCurrentWorkStandard() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => masterApi.setCurrentWorkStandard(id).then(r => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['master', 'work-standards'] }),
  })
}

// Quality Standards
export function useQualityStandards(params?: Parameters<typeof masterApi.listQualityStandards>[0]) {
  return useQuery({
    queryKey: masterKeys.qualityStandards(params),
    queryFn: () => masterApi.listQualityStandards(params).then(r => r.data),
    staleTime: MASTER_STALE,
  })
}

export function useCreateQualityStandard() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: QualityStandardCreate) => masterApi.createQualityStandard(data).then(r => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['master', 'quality-standards'] }),
  })
}

export function useUpdateQualityStandard() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: QualityStandardUpdate }) =>
      masterApi.updateQualityStandard(id, data).then(r => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['master', 'quality-standards'] }),
  })
}

export function useSetCurrentQualityStandard() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => masterApi.setCurrentQualityStandard(id).then(r => r.data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['master', 'quality-standards'] }),
  })
}
