import type { Metadata } from 'next'
import { ThemeProvider } from 'next-themes'
import { MESToaster } from '@/components/mes/feedback/Toast'
import { Providers } from './providers'
import './globals.css'

export const metadata: Metadata = {
  title: '경동글로벌텍 MES',
  description: '제조AI 특화 스마트공장 MES',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" suppressHydrationWarning>
      <body className="min-h-screen">
        <ThemeProvider attribute="class" defaultTheme="light" enableSystem>
          <Providers>
            {children}
            <MESToaster richColors position="top-right" />
          </Providers>
        </ThemeProvider>
      </body>
    </html>
  )
}
