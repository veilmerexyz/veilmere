import { useState } from 'react'
import { Ring } from './Ledger.tsx'
import { Num, Record } from './Home.tsx'

/** Internal page, not in the navigation: replays each animation so it can be watched. */
export function MotionPage() {
  const [k, setK] = useState(0)
  const again = () => setK((x) => x + 1)
  return (
    <div className="mo">
      <header className="pg-head"><h1>Motion</h1><p className="lede">Every animation on the site, replayed on demand. With reduced motion turned on in the system, each one shows its final state at once.</p></header>
      <p><button type="button" onClick={again}>Replay all</button></p>
      <div key={k} className="mo-grid">
        <section className="hm-hero go" style={{ padding: 'var(--s6)' }}><h1 style={{ fontSize: 'var(--fs-44)' }}><span className="hm-l"><span>Privacy control</span></span><span className="hm-l"><span>for Robinhood Chain.</span></span></h1><p className="hm-sub">Home load: each headline line rises behind a mask, 600 ms, 80 ms apart. Then the sentence and the actions.</p><div className="hm-acts"><button type="button">Create a pay link</button></div></section>
        <section style={{ gridColumn: '1 / -1' }}><p className="note">The hero record: yellow marks draw across the 13 exposed fields, 45 ms apart, and the count runs to 13. Switch to Veiled and black bars cover the same fields while the count runs back to 0. The switch lands on a spring.</p><Record /></section>
        <section className="win"><div className="bar"><b>Numbers count up on view</b></div><p className="pad mo-big"><Num v={141722353} f={(n) => n.toLocaleString('en-US')} /></p></section>
        <section className="win"><div className="bar"><b>Score ring draws, factors arrive</b></div><div className="pad mo-ring"><Ring value={58} size={104} stroke={5} /><table className="stag"><tbody>{['Holds stock tokens', 'First source is labeled', 'Reused counterparties', 'Approvals open'].map((t) => <tr key={t}><td>{t}</td></tr>)}</tbody></table></div></section>
        <section className="win"><div className="bar"><b>Loading skeleton</b></div><div className="skel" aria-hidden="true"><i /><i /><i /></div></section>
        <section className="win"><div className="bar"><b>Success confirms what changed</b></div><p className="pad"><a className="ok-in" href="#motion">Swept, 0x7a3f…c91e</a></p></section>
        <section className="win"><div className="bar"><b>Error shakes once</b></div><div className="pad"><p className="err">Enter a full 0x address, 42 characters.</p></div></section>
        <section className="win"><div className="bar"><b>Press and page change</b></div><div className="pad"><p className="note">A button presses to 97% in 100 ms. Moving between pages fades in over 180 ms with a 6 px rise.</p><button type="button">Press me</button></div></section>
        <section className="win"><div className="bar"><b>Scroll-linked on Home</b></div><div className="pad"><p className="note">Three parts follow the scroll and are not replayed here: the count of facts read in What one address tells a stranger, the words of the paper statement lighting up, and the ERC-5564 diagram that holds while its five steps play.</p></div></section>
      </div>
    </div>
  )
}
