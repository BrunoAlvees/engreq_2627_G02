import { useEffect, useState } from 'react'
import { locale, useLanguage, useT } from '../i18n/language.ts'
import LanguageSwitch from '../i18n/LanguageSwitch.tsx'
import { shellRole } from '../notifications/format.ts'
import { useSession } from '../session/SessionContext.ts'
import { AppShell, Badge, Button, Card, Notice, PageHeader } from '../ui'
import { loadFacts } from './load.ts'
import { messages } from './messages.ts'
import { type Area, type Todo, todosOf } from './todos.ts'
import './home.css'

const AREAS: Area[] = ['manager', 'producer', 'coproducer']
const day = (iso: string) => iso.split('-').reverse().join('/') // dd/mm/yyyy (NFR-14)

// The first screen after sign-in: what is waiting for this person, in every role, with a button to where it is done.
export default function Home() {
  const { lang } = useLanguage()
  const t = useT(messages)
  const me = useSession()
  const [todos, setTodos] = useState<Todo[]>()
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let current = true
    void loadFacts(me).then((r) => {
      if (!current) return
      setTodos(todosOf(r.facts))
      setFailed(r.failed)
    })
    return () => {
      current = false
    }
  }, [me])

  const text = (todo: Todo) => {
    const { cents, date } = todo.vars
    return t(todo.key, {
      ...todo.vars,
      ...(date ? { date: day(String(date)) } : {}),
      ...(cents !== undefined ? { amount: (Number(cents) / 100).toLocaleString(locale(lang), { style: 'currency', currency: 'EUR' }) } : {}),
    })
  }

  return (
    <AppShell role={shellRole(me)} active="home" user={{ name: me.person.name, detail: me.person.email }}>
      <PageHeader eyebrow={t('kicker')} title={t('title')} actions={<LanguageSwitch />} />
      <div className="home-stack">
        {failed && <Notice tone="error">{t('failed')}</Notice>}
        {!todos && <p className="home-hint">{t('loading')}</p>}
        {todos?.length === 0 && !failed && <Card><p>{t('nothing')}</p></Card>}
        {todos && AREAS.filter((area) => todos.some((x) => x.area === area)).map((area) => (
          <section key={area} className="home-area">
            <h2>{t(`area_${area}`)}</h2>
            <ul className="home-list">
              {todos.filter((x) => x.area === area).map((todo) => (
                <li key={`${todo.key}-${JSON.stringify(todo.vars)}`} className={todo.urgent ? 'is-urgent' : undefined}>
                  <span className="home-text">{todo.urgent && <Badge tone="warning">{t('urgent')}</Badge>} {text(todo)}</span>
                  <Button variant={todo.urgent ? 'primary' : 'secondary'} onClick={() => window.location.assign(todo.path)}>
                    {t('go')}
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </AppShell>
  )
}
