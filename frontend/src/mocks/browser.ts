import { setupWorker } from 'msw/browser'
import { dashboardHandlers } from './handlers/dashboard'
import { authHandlers } from './handlers/auth'
import { adminHandlers } from './handlers/admin'
import { inventoryHandlers } from './handlers/inventory'
import { m3Handlers } from './handlers/m3'
import { shipmentHandlers } from './handlers/m4'
import { m5Handlers } from './handlers/m5'
import { dataMgmtHandlers } from './handlers/dataMgmtHandlers'
import { kpiHandlers } from './handlers/kpiHandlers'
import { masterHandlers } from './handlers/master'
import { aiAgentHandlers } from './handlers/aiAgentHandlers'

export const worker = setupWorker(
  ...dashboardHandlers,
  ...authHandlers,
  ...adminHandlers,
  ...inventoryHandlers,
  ...m3Handlers,
  ...shipmentHandlers,
  ...m5Handlers,
  ...dataMgmtHandlers,
  ...kpiHandlers,
  ...masterHandlers,
  ...aiAgentHandlers,
)
