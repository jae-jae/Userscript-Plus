import type { JSX } from 'preact'

interface IconProps {
  size?: number
  class?: string
}

function Svg({
  size = 16,
  class: className,
  children,
}: IconProps & { children: preact.ComponentChildren }): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
      focusable="false"
      class={className}
    >
      {children}
    </svg>
  )
}

/** Userscript+ mark: four rounded tiles, one in the accent color (see assets/logo). */
export function LogoIcon({ size = 16, class: className }: IconProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      class={className}
    >
      <rect x="2.75" y="2.75" width="8" height="8" rx="2.3" fill="currentColor" />
      <rect x="13.25" y="2.75" width="8" height="8" rx="2.3" fill="currentColor" />
      <rect x="2.75" y="13.25" width="8" height="8" rx="2.3" fill="currentColor" />
      <rect
        x="13.25"
        y="13.25"
        width="8"
        height="8"
        rx="2.3"
        fill="var(--usp-mark-accent, var(--usp-accent))"
      />
    </svg>
  )
}

export function SearchIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </Svg>
  )
}

export function CloseIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M18 6 6 18M6 6l12 12" />
    </Svg>
  )
}

export function SettingsIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
    </Svg>
  )
}

export function DownloadIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
    </Svg>
  )
}

export function ExternalLinkIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M14 5h5v5M10 14 19 5M19 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5" />
    </Svg>
  )
}

export function ThumbUpIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M7 10v11H4a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1h3Zm0 0 4-7a2 2 0 0 1 2 2v4h5.5a2 2 0 0 1 1.96 2.39l-1.2 6A2 2 0 0 1 17.3 19H7" />
    </Svg>
  )
}

export function UserIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20a8 8 0 0 1 16 0" />
    </Svg>
  )
}

export function ClockIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </Svg>
  )
}

export function ChevronDownIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="m6 9 6 6 6-6" />
    </Svg>
  )
}

export function ChevronUpIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="m18 15-6-6-6 6" />
    </Svg>
  )
}

export function ChevronLeftIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="m15 18-6-6 6-6" />
    </Svg>
  )
}

export function ChevronRightIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="m9 18 6-6-6-6" />
    </Svg>
  )
}

export function CheckIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M20 6 9 17l-5-5" />
    </Svg>
  )
}

export function ArrowUpRightIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M7 17 17 7M7 7h10v10" />
    </Svg>
  )
}

export function SlidersIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <line x1="21" x2="14" y1="4" y2="4" />
      <line x1="10" x2="3" y1="4" y2="4" />
      <line x1="21" x2="12" y1="12" y2="12" />
      <line x1="8" x2="3" y1="12" y2="12" />
      <line x1="21" x2="16" y1="20" y2="20" />
      <line x1="12" x2="3" y1="20" y2="20" />
      <line x1="14" x2="14" y1="2" y2="6" />
      <line x1="8" x2="8" y1="10" y2="14" />
      <line x1="16" x2="16" y1="18" y2="22" />
    </Svg>
  )
}

export function SortLinesIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="m3 16 4 4 4-4M7 20V4M11 4h10M11 8h7M11 12h4" />
    </Svg>
  )
}

export function FilterIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M3 5h18l-7 8v5l-4 2v-7L3 5Z" />
    </Svg>
  )
}

export function SortAscIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M4 6h7M4 12h5M4 18h3M17 18V6m0 0-3 3m3-3 3 3" />
    </Svg>
  )
}

export function SortDescIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M4 6h7M4 12h5M4 18h3M17 6v12m0 0-3-3m3 3 3-3" />
    </Svg>
  )
}

export function RefreshIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" />
    </Svg>
  )
}

export function GlobeIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
    </Svg>
  )
}

export function EyeOffIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 19C6.5 19 2 12 2 12a18.5 18.5 0 0 1 4.22-5.12M9.9 4.24A10.94 10.94 0 0 1 12 4c5.5 0 10 8 10 8a18.5 18.5 0 0 1-2.55 3.63M14.12 14.12a3 3 0 1 1-4.24-4.24M3 3l18 18" />
    </Svg>
  )
}

export function AlertIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z" />
      <path d="M12 9v4M12 17h.01" />
    </Svg>
  )
}

export function SmartphoneIcon(props: IconProps): JSX.Element {
  return (
    <Svg {...props}>
      <rect x="6" y="2" width="12" height="20" rx="2" ry="2" />
      <path d="M12 18h.01" />
    </Svg>
  )
}
