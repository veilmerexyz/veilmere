import { useState } from 'react'
import { addContact, removeContact, type SealedBook } from '../../core/contacts.ts'
import { createBook, lockBook, savedBook, setContacts, unlockBook, useContacts } from '../contactStore.ts'
import { download } from '../download.ts'
import { Link, Page } from '../ui.tsx'
import { Badge, Button, Card as Win, Field, Table } from '../kit.tsx'
import { Illo } from '../illos.tsx'

function Gate() {
  const saved = savedBook()
  const [pw, setPw] = useState('')
  const [err, setErr] = useState('')
  const [file, setFile] = useState<SealedBook | null>(null)
  const sealed = file ?? saved
  const go = async () => {
    setErr('')
    try {
      if (sealed) await unlockBook(pw, sealed)
      else await createBook(pw)
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  return (
    <Win title={sealed ? 'Unlock contacts' : 'Create your address book'} right="encrypted in this browser">
      <div className="pad empty">
        <h2>{sealed ? 'Enter your password' : 'Save recipients, encrypted'}</h2>
        <p>{sealed ? 'Contacts are kept encrypted in this browser. The password never leaves the page, and it cannot be recovered.' : 'Contacts store the meta-address of people you pay, with a label and a note. They are encrypted with a password and never sent to a server. Choose a password of at least 8 characters. It cannot be recovered.'}</p>
        <div className="btnrow">
          <input className="filter wide" type="password" value={pw} onChange={(e) => setPw(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void go()} placeholder={sealed ? 'Contacts password' : 'New password, 8+ characters'} />
          <Button disabled={pw.length < 8} onClick={() => void go()}>{sealed ? 'Unlock' : 'Create'}</Button>
          <label className="btn ghost filebtn">Import file
            <input type="file" accept="application/json" onChange={async (e) => { const f = e.target.files?.[0]; if (f) { try { setFile(JSON.parse(await f.text()) as SealedBook); setErr('') } catch { setErr('That file is not valid JSON') } } }} />
          </label>
        </div>
        {err && <p className="err">{err}</p>}
      </div>
    </Win>
  )
}

export function ContactsPage() {
  const list = useContacts()
  const [label, setLabel] = useState('')
  const [rec, setRec] = useState('')
  const [note, setNote] = useState('')
  const [err, setErr] = useState('')
  if (!list) return <Page title="Contacts" status="Live (beta)" lede="Save the people you pay. Labels and notes are encrypted in this browser and never sent to a server."><Gate /></Page>
  const add = async () => {
    setErr('')
    try {
      await setContacts(addContact(list, { label, recipient: rec, note }))
      setLabel(''); setRec(''); setNote('')
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  return (
    <Page title="Contacts" status="Live (beta)" lede="Save the people you pay. Labels and notes are encrypted in this browser and never sent to a server.">
      <Win title="Add a contact" right={`${list.length} saved`}>
        <div className="pad form">
          <Field label="Label"><input className="filter wide" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ana, design" maxLength={40} /></Field>
          <Field label="Meta-address or pay link"><input className="filter wide" value={rec} onChange={(e) => setRec(e.target.value)} placeholder="st:eth:0x... or https://.../pay#..." spellCheck={false} /></Field>
          <Field label="Note, optional"><input className="filter wide" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Only you can read this" maxLength={80} /></Field>
          <div className="btnrow"><Button disabled={!label.trim() || !rec.trim()} onClick={() => void add()}>Save contact</Button></div>
          {err && <p className="err">{err}</p>}
        </div>
      </Win>
      <Win title="Saved contacts" right={<Badge on>Unlocked</Badge>}>
        {list.length === 0 ? (
          <div className="pad empty"><Illo k="contacts" /><h2>No contacts yet</h2><p>Add a recipient above. You can then pick them in <Link to="/send">Send</Link> and <Link to="/payroll">Payroll</Link>.</p></div>
        ) : (
          <Table head={[{ label: 'Label', w: '22%' }, { label: 'Meta-address', w: '42%' }, { label: 'Note', w: '22%' }, { label: '', right: true, w: '14%' }]}>
            {list.map((c) => (
              <tr key={c.id}>
                <td data-l="Label">{c.label}</td>
                <td data-l="Meta-address" className="m">{c.meta.slice(0, 14)}...{c.meta.slice(-8)}</td>
                <td data-l="Note" className="dim">{c.note || 'None'}</td>
                <td data-l="" className="r"><Button variant="ghost" onClick={() => void setContacts(removeContact(list, c.id))}>Remove</Button></td>
              </tr>
            ))}
          </Table>
        )}
      </Win>
      <div className="btnrow">
        <Button variant="ghost" onClick={() => { const s = savedBook(); if (s) download('veilmere-contacts.json', 'application/json', JSON.stringify(s)) }}>Export encrypted file</Button>
        <Button variant="ghost" onClick={lockBook}>Lock</Button>
      </div>
      <p className="note">The export is the encrypted file only. Without the password it cannot be read. If you clear this browser's data without exporting, the contacts are gone.</p>
    </Page>
  )
}

/** A small picker for Send and Payroll. Shows nothing until the book is unlocked. */
export function ContactPicker({ onPick }: { onPick: (meta: string, label: string) => void }) {
  const list = useContacts()
  if (!list) return <p className="note">Saved recipients are in <Link to="/contacts">Contacts</Link>. Unlock them to pick one here.</p>
  if (!list.length) return <p className="note">No saved contacts yet. Add some in <Link to="/contacts">Contacts</Link>.</p>
  return (
    <div className="btnrow">
      <select className="filter" defaultValue="" onChange={(e) => { const c = list.find((x) => x.id === e.target.value); if (c) onPick(c.meta, c.label); e.target.value = '' }} aria-label="Pick a contact">
        <option value="">Pick a contact</option>
        {list.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select>
    </div>
  )
}
