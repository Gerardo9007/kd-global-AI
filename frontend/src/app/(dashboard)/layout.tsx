import { Shell } from '@/components/mes/layout/Shell'
import { MSWInit } from '../msw-init'

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <MSWInit />
      <Shell>{children}</Shell>
    </>
  )
}
