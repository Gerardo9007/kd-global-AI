interface VersionBadgeProps {
  version: string
  isCurrent: boolean
}

export function VersionBadge({ version, isCurrent }: VersionBadgeProps) {
  return (
    <span className="inline-flex items-center gap-1">
      <span className="text-xs font-mono px-2 py-0.5 rounded bg-gray-100 text-gray-700 border">
        {version}
      </span>
      {isCurrent && (
        <span className="text-xs px-1.5 py-0.5 rounded bg-green-100 text-green-700 font-medium">
          현행
        </span>
      )}
    </span>
  )
}
