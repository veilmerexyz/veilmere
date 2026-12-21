import type { ReactNode } from 'react'

/* Tool icons, drawn by hand on a 32 grid with one stroke weight so they match the type.
   Parts with class "mv" move when their card is hovered or focused (see .pg-card in styles.css).
   Class "sig" is reserved for one-time addresses. */
const Ico = ({ children }: { children: ReactNode }) => (
  <svg className="ico" viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
)

export const ICONS: Record<string, ReactNode> = {
  receive: <Ico><circle cx="7" cy="16" r="3" /><g className="mv mv-fan"><path d="M10 16h6M16 16l7-8M16 16h7M16 16l7 8" /><circle className="sig" cx="25" cy="7" r="2" /><circle className="sig" cx="25.5" cy="16" r="2" /><circle className="sig" cx="25" cy="25" r="2" /></g></Ico>,
  send: <Ico><rect x="4" y="9" width="11" height="14" rx="2" /><g className="mv mv-x"><path d="M13 16h12M21 12l4 4-4 4" /></g><circle className="sig" cx="28" cy="16" r="1.5" /></Ico>,
  reveal: <Ico><path d="M5 9h12M5 14h8M5 19h10M5 24h6" /><g className="mv mv-scan"><circle cx="21" cy="18" r="5" /><path d="M24.6 21.6 28 25" /></g></Ico>,
  account: <Ico><rect x="4" y="9" width="24" height="16" rx="3" /><path d="M4 13h24" /><g className="mv mv-x"><rect x="19" y="16" width="9" height="5" rx="1.5" /></g></Ico>,
  approvals: <Ico><rect x="4" y="7" width="24" height="8" rx="4" /><rect x="4" y="18" width="24" height="8" rx="4" /><circle className="mv mv-knob" cx="8" cy="11" r="2.2" /><circle cx="24" cy="22" r="2.2" /></Ico>,
  payroll: <Ico><rect x="5" y="4" width="22" height="24" rx="2" /><path className="mv mv-r1" d="M10 11h12" /><path className="mv mv-r2" d="M10 16h12" /><path className="mv mv-r3" d="M10 21h8" /></Ico>,
  contacts: <Ico><circle cx="13" cy="12" r="4" /><path d="M6 25c0-4 3.1-7 7-7s7 3 7 7" /><g className="mv mv-x"><path d="M22 10h6M22 15h6M24 20h4" /></g></Ico>,
  portfolio: <Ico><path d="M4 27h24" /><path className="mv mv-b1" d="M8 23v-6" /><path className="mv mv-b2" d="M14 23V9" /><path className="mv mv-b3" d="M20 23V13" /><path className="mv mv-b4" d="M26 23V6" /></Ico>,
  vault: <Ico><g className="mv mv-l"><circle cx="9" cy="16" r="4" /><path d="M13 16h3" /></g><g className="mv mv-rr"><path d="M18 16h10M24 16v4M28 16v3" /></g></Ico>,
  agents: <Ico><rect x="4" y="6" width="24" height="20" rx="3" /><path d="M9 13l4 3-4 3" /><path className="mv mv-blink" d="M16 20h7" /></Ico>,
  all: <Ico><g className="mv mv-tl"><rect x="5" y="5" width="9" height="9" rx="2" /></g><g className="mv mv-tr"><rect x="18" y="5" width="9" height="9" rx="2" /></g><g className="mv mv-bl"><rect x="5" y="18" width="9" height="9" rx="2" /></g><g className="mv mv-br"><rect x="18" y="18" width="9" height="9" rx="2" /></g></Ico>,
  compare: <Ico><g className="mv mv-pl"><circle cx="12" cy="16" r="7.5" /></g><g className="mv mv-pr"><circle cx="20" cy="16" r="7.5" /></g></Ico>,
  batch: <Ico><path d="M5 9h3M5 16h3M5 23h3" /><path className="mv mv-r1" d="M12 9h15" /><path className="mv mv-r2" d="M12 16h11" /><path className="mv mv-r3" d="M12 23h7" /></Ico>,
  fixes: <Ico><rect x="5" y="5" width="22" height="22" rx="3" /><path className="mv mv-draw" pathLength="1" d="M10 16.5l4 4 8-9" /></Ico>,
  share: <Ico><rect x="4" y="8" width="24" height="16" rx="2" /><g className="mv mv-x"><circle cx="13" cy="16" r="4" /></g><path d="M20 14h4M20 18h3" /></Ico>,
  track: <Ico><path d="M4 17h6l3-7 5 13 3-6h7" /><circle className="mv mv-blink" cx="28" cy="17" r="1.6" /></Ico>,
  tokens: <Ico><g className="mv mv-up"><ellipse cx="16" cy="9" rx="9" ry="3.5" /></g><path d="M7 9v6c0 1.9 4 3.5 9 3.5s9-1.6 9-3.5V9" /><path d="M7 15v6c0 1.9 4 3.5 9 3.5s9-1.6 9-3.5v-6" /></Ico>,
  whales: <Ico><g className="mv mv-x"><path d="M3 12c3-3 6-3 8 0s5 3 8 0 5-3 8 0" /></g><path d="M3 20c3-3 6-3 8 0s5 3 8 0 5-3 8 0" /></Ico>,
  api: <Ico><path d="M11 6c-3 0-4 1.5-4 4v2c0 2-1 3-3 4 2 1 3 2 3 4v2c0 2.5 1 4 4 4M21 6c3 0 4 1.5 4 4v2c0 2 1 3 3 4-2 1-3 2-3 4v2c0 2.5-1 4-4 4" /><path className="mv mv-blink" d="M13 16h6" /></Ico>,
  docs: <Ico><path d="M16 9c-3-2-7-2.5-11-2v17c4-.5 8 0 11 2 3-2 7-2.5 11-2V7c-4-.5-8 0-11 2zM16 9v17" /><g className="mv mv-x"><path d="M19 13h5M19 17h4" /></g></Ico>,
  access: <Ico><path d="M5 23a11 11 0 0 1 22 0" /><g className="mv mv-dial"><path d="M16 23l-5-6" /></g><circle cx="16" cy="23" r="1.5" /></Ico>,
}
