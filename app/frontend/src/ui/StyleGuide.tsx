// Example page at /ui: every base component with sample content from the TP2 domain model.
// It is a reference for building screens, not a user story.
import { useState } from 'react'
import { AppShell, Badge, Button, Card, Notice, PageHeader, SelectField, Table, Tabs, TextField, formatDate, formatMoney } from './index'

type Filter = 'all' | 'simple' | 'basket'

const OFFERS = [
  { name: 'Cabaz de legumes', detail: '~2,5–3 kg', kind: 'basket' as const, price: 1600, active: true },
  { name: 'Batata', detail: 'saco de 2 kg', kind: 'simple' as const, price: 360, active: true },
  { name: 'Doce de figo', detail: 'frasco de 250 g', kind: 'simple' as const, price: 440, active: false },
]

export default function StyleGuide() {
  const [filter, setFilter] = useState<Filter>('all')
  const [screen, setScreen] = useState('catalogue')
  const rows = OFFERS.filter((o) => filter === 'all' || o.kind === filter)
  return (
    <AppShell role="producer" active={screen} onNavigate={setScreen} user={{ name: 'BioGoods', detail: 'AMAP Porto' }}>
      <PageHeader eyebrow="Área do produtor" title="Cabaz e catálogo"
        actions={<><Button variant="secondary">Nova oferta simples</Button><Button>Adicionar produto</Button></>} />
      <div className="ui-grid-2">
        <Card highlight title="Composição de 15/12/2026" aside={<Badge tone="warning">Por publicar</Badge>}>
          <form className="ui-form" onSubmit={(e) => e.preventDefault()}>
            <div className="ui-form-row">
              <SelectField label="Produto" defaultValue="batata"><option value="batata">Batata</option><option>Cenoura</option></SelectField>
              <TextField label="Quantidade" defaultValue="1,5" />
              <SelectField label="Unidade" defaultValue="kg"><option value="kg">kg</option><option>unidade</option><option>molho</option></SelectField>
            </div>
            <TextField label="Nome do cabaz" placeholder="ex.: Cabaz de legumes" error="O nome é obrigatório." />
            <Notice>Entrega a {formatDate('2026-12-15')}: a composição pode mudar em cada data (D4).</Notice>
            <Button type="submit">Guardar composição</Button>
          </form>
        </Card>
        <Card title="Catálogo" aside={<Tabs value={filter} onChange={setFilter}
          options={[{ value: 'all', label: 'Todos' }, { value: 'simple', label: 'Simples' }, { value: 'basket', label: 'Cabazes' }]} />}>
          <Table columns={['Oferta', 'Tipo', 'Preço de referência', 'Estado', '']}>
            {rows.map((o) => (
              <tr key={o.name}>
                <td><strong>{o.name}</strong><small>{o.detail}</small></td>
                <td>{o.kind === 'basket' ? 'Cabaz' : 'Simples'}</td>
                <td>{formatMoney(o.price)}</td>
                <td>{o.active ? <Badge tone="success">Ativo</Badge> : <Badge>Fora de época</Badge>}</td>
                <td><Button variant="link">Editar</Button></td>
              </tr>
            ))}
          </Table>
        </Card>
      </div>
      <Notice tone="error">Exemplo de erro da API (422): o preço tem de ser maior do que 0.</Notice>
    </AppShell>
  )
}
