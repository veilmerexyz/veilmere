import type { ReactNode } from 'react'

/* Tool icons: rendered objects in one style (public/art). Keys match the route names. */
const obj = (file: string) => <img className="ico3d" src={`/art/ico-${file}.webp`} alt="" width="192" height="192" decoding="async" />
const tool = (name: string) => obj(name)

export const ICONS: Record<string, ReactNode> = {
  receive: tool('receive'),
  send: tool('send'),
  reveal: tool('reveal'),
  account: tool('account'),
  view: tool('view'),
  approvals: tool('approvals'),
  payroll: tool('payroll'),
  contacts: tool('contacts'),
  portfolio: tool('portfolio'),
  vault: tool('vault'),
  agents: tool('agents'),
  compare: tool('compare'),
  batch: tool('batch'),
  fixes: tool('fixes'),
  share: tool('share'),
  track: tool('track'),
  whales: tool('whales'),
  docs: tool('docs'),
  tokens: tool('tokens'),
  api: tool('api'),
  access: tool('access'),
  all: tool('all'),
}
