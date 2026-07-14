'use client'
import Link from 'next/link'
import { PageHeader } from '@/components/mes/layout/PageHeader'

interface DomainCard {
  href: string
  title: string
  subtitle: string
  icon: string
  color: string
}

const DOMAINS: DomainCard[] = [
  {
    href: '/master/customers',
    title: '거래처 관리',
    subtitle: '고객사·공급사 코드, 연락처, 결제조건',
    icon: '🏢',
    color: 'border-blue-200 hover:border-blue-400 hover:bg-blue-50/40',
  },
  {
    href: '/master/products',
    title: '제품 카탈로그',
    subtitle: '제품코드, 재질, 두께, 용량, 단가',
    icon: '🔩',
    color: 'border-purple-200 hover:border-purple-400 hover:bg-purple-50/40',
  },
  {
    href: '/master/processes',
    title: '공정 코드',
    subtitle: '공정 순서, 사이클타임, 담당 설비',
    icon: '⚙️',
    color: 'border-orange-200 hover:border-orange-400 hover:bg-orange-50/40',
  },
  {
    href: '/master/equipment',
    title: '설비 마스터',
    subtitle: '설비코드, PLC IP, 운영 공정',
    icon: '🏭',
    color: 'border-green-200 hover:border-green-400 hover:bg-green-50/40',
  },
  {
    href: '/master/work-standards',
    title: '작업표준서',
    subtitle: '공정별 작업 절차·조건 버전 관리',
    icon: '📋',
    color: 'border-teal-200 hover:border-teal-400 hover:bg-teal-50/40',
  },
  {
    href: '/master/quality-standards',
    title: '품질기준서',
    subtitle: '제품·공정별 검사 기준값 버전 관리',
    icon: '✅',
    color: 'border-red-200 hover:border-red-400 hover:bg-red-50/40',
  },
]

export default function MasterIndexPage() {
  return (
    <div className="space-y-6 max-w-[1400px] mx-auto">
      <PageHeader
        title="기준정보관리"
        subtitle="M7 — 거래처·제품·공정·설비·표준서 마스터 데이터 통합 관리"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {DOMAINS.map(domain => (
          <Link
            key={domain.href}
            href={domain.href}
            className={`flex items-start gap-4 p-5 rounded-xl border-2 bg-white transition-colors ${domain.color}`}
          >
            <span className="text-3xl flex-shrink-0">{domain.icon}</span>
            <div>
              <div className="font-semibold text-base text-gray-800">{domain.title}</div>
              <div className="text-sm text-gray-500 mt-0.5">{domain.subtitle}</div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  )
}
