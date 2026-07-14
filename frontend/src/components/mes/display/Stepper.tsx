import { cn } from '@/lib/utils'

interface Step {
  title: string
  description?: string
}

interface StepperProps {
  steps: Step[]
  currentStep: number
  onStepClick?: (index: number) => void
  className?: string
}

export function Stepper({ steps, currentStep, onStepClick, className }: StepperProps) {
  return (
    <div className={cn('flex items-start', className)}>
      {steps.map((step, i) => {
        const isDone = i < currentStep
        const isCurrent = i === currentStep
        const isClickable = onStepClick !== undefined && (isDone || isCurrent)

        return (
          <div key={i} className="flex-1 flex flex-col items-center relative">
            {/* 연결선 */}
            {i < steps.length - 1 && (
              <div
                className="absolute top-4 left-1/2 w-full h-0.5 -translate-y-1/2"
                style={{ background: isDone ? 'var(--color-mes-normal)' : 'var(--border)' }}
              />
            )}

            {/* 스텝 원 */}
            <button
              onClick={() => isClickable && onStepClick?.(i)}
              disabled={!isClickable}
              className={cn(
                'relative z-10 w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold transition-all',
                isDone && 'bg-[var(--color-mes-normal)] text-white',
                isCurrent && 'bg-primary text-white ring-4 ring-primary/20',
                !isDone && !isCurrent && 'bg-muted text-muted-foreground',
                isClickable && 'cursor-pointer'
              )}
            >
              {isDone ? '✓' : i + 1}
            </button>

            {/* 레이블 */}
            <div className="mt-2 text-center px-1">
              <p className={cn('text-xs font-medium', isCurrent ? 'text-primary' : isDone ? 'text-foreground' : 'text-muted-foreground')}>
                {step.title}
              </p>
              {step.description && (
                <p className="text-[10px] text-muted-foreground mt-0.5">{step.description}</p>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
