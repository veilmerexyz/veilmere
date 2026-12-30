import type { CSSProperties, ReactNode } from 'react'

/* Empty-state drawings, in the same hand as the tool icons: one stroke weight, no fills.
   Dashed outlines mean "not here yet". Signal blue is kept for one-time addresses, yellow for what is exposed.
   Lines with class "dr" draw themselves in once; "fd" parts fade in after them. */
const S = ({ children, label }: { children: ReactNode; label: string }) => (
  <svg className="illo" viewBox="0 0 160 96" width="160" height="96" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={label}>{children}</svg>
)
const d = (i: number) => ({ '--d': i } as CSSProperties)

const ILLOS: Record<string, ReactNode> = {
  keys: (
    <S label="A key ring with no key on it">
      <path className="dr" pathLength={1} style={d(0)} d="M20 48a12 12 0 1 0 24 0a12 12 0 1 0 -24 0" />
      <path className="dr" pathLength={1} style={d(1)} d="M44 48h12" />
      <g className="fd" style={d(2)} strokeDasharray="5 5">
        <circle cx="78" cy="48" r="18" />
        <circle cx="78" cy="48" r="6" />
        <path d="M96 48h48M126 48v14M138 48v10" />
      </g>
      <path className="dr" pathLength={1} style={d(1)} d="M14 86h132" opacity=".3" />
    </S>
  ),
  payments: (
    <S label="A pay link with no payments yet">
      <rect className="dr" pathLength={1} style={d(0)} x="10" y="36" width="44" height="24" rx="12" />
      <path className="dr" pathLength={1} style={d(0)} d="M22 48h20" opacity=".5" />
      <path className="dr" pathLength={1} style={d(1)} d="M54 48h22M76 48l26-26M76 48h26M76 48l26 26" opacity=".5" />
      <g className="fd sig" style={d(2)} strokeDasharray="3 4">
        <circle cx="116" cy="22" r="9" />
        <circle cx="116" cy="48" r="9" />
        <circle cx="116" cy="74" r="9" />
      </g>
    </S>
  ),
  contacts: (
    <S label="An open address book with blank lines">
      <path className="dr" pathLength={1} style={d(0)} d="M80 22c-12-6-30-7-46-5v58c16-2 34-1 46 5 12-6 30-7 46-5V17c-16-2-34-1-46 5zM80 22v58" />
      <g className="fd" style={d(1)} strokeDasharray="3 5" opacity=".6">
        <path d="M44 34h26M44 44h22M44 54h26M90 34h26M90 44h22M90 54h26" />
      </g>
      <path className="dr" pathLength={1} style={d(2)} d="M136 72v12M130 78h12" />
    </S>
  ),
  wallet: (
    <S label="A wallet waiting to be connected">
      <rect className="dr" pathLength={1} style={d(0)} x="34" y="24" width="72" height="50" rx="8" />
      <path className="dr" pathLength={1} style={d(0)} d="M34 36h72" />
      <rect className="dr" pathLength={1} style={d(1)} x="84" y="44" width="22" height="16" rx="5" />
      <g className="fd" style={d(2)}>
        <rect x="116" y="30" width="30" height="14" rx="7" opacity=".5" />
        <circle cx="123" cy="37" r="3.5" opacity=".5" />
        <rect x="116" y="54" width="30" height="14" rx="7" opacity=".5" />
        <circle cx="139" cy="61" r="3.5" opacity=".5" />
      </g>
    </S>
  ),
}

const ART: Record<string, string> = { payments: 'ico-receive', contacts: 'ico-contacts', keys: 'ico-all', wallet: 'ico-approvals', approvals: 'ico-approvals' }
export const Illo = ({ k }: { k: keyof typeof ILLOS | string }) => (ART[k] ? <img className="illo3d" src={`/art/${ART[k]}.webp`} alt="" width="192" height="192" /> : ILLOS[k] ? <div className="illo-w">{ILLOS[k]}</div> : null)
