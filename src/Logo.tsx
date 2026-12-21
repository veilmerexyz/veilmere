import { useId } from 'react'

/** Veilmere mark, "the mere": a sun on the waterline of a lake (mere), cut by one veil line, its reflection
 *  broken into pieces. Source of truth for the shape: design/logo/mark.mjs.
 *  On load the sun rises out of the water and the reflection settles; on hover the reflection drifts. */
export function Mark({ size = 24 }: { size?: number }) {
  const id = useId()
  const sun = id + 's', sky = id + 'k'
  return (
    <svg className="vm" width={size} height={size} viewBox="0 0 32 32" role="img" aria-label="Veilmere" style={{ display: 'block' }} fill="#EDEDEA">
      <defs>
        <clipPath id={sun}><path d="M6.5 16a9.5 9.5 0 0 1 19 0z" /></clipPath>
        <clipPath id={sky}><rect width="32" height="17.4" /></clipPath>
      </defs>
      <g clipPath={`url(#${sky})`}>
        <g className="vm-sun">
          <g clipPath={`url(#${sun})`}><rect x="0" y="0" width="32" height="10.4" /><rect x="0" y="12.2" width="32" height="4" /></g>
        </g>
      </g>
      <rect className="vm-line" x="3" y="17.8" width="26" height="2.2" rx="1.1" />
      <rect className="vm-r vm-r1" x="7" y="22" width="7.5" height="2.2" rx="1.1" />
      <rect className="vm-r vm-r2" x="17" y="22" width="8" height="2.2" rx="1.1" />
      <rect className="vm-r vm-r3" x="11" y="26.2" width="4" height="2.2" rx="1.1" />
      <rect className="vm-r vm-r4" x="17.5" y="26.2" width="3.5" height="2.2" rx="1.1" />
    </svg>
  )
}
