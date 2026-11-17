import { useEffect, useState } from 'react'
import { api, errorMessage } from '../../lib/api'
import { Card, Table, Badge, EmptyState, Spinner, PageHeader, Button, Input, Select, Field } from '../../components/ui'

interface PageSetting {
  page_key: string
  page_name: string
  route_path: string
  category: string
  description: string
  enabled: boolean
  last_updated_by?: string
  last_updated_at: string
}

export default function PageManagement() {
  const [settings, setSettings] = useState<PageSetting[] | null>(null)
  const [error, setError] = useState('')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [savingKey, setSavingKey] = useState<string | null>(null)

  const load = async () => {
    setError('')
    try {
      const { data } = await api.get<{ data: PageSetting[] }>('/page-settings')
      setSettings(data.data || [])
    } catch (err) {
      setError(errorMessage(err, 'Failed to load page settings'))
    }
  }

  useEffect(() => { load() }, [])

  const toggle = async (key: string, enabled: boolean) => {
    setSavingKey(key)
    setError('')
    try {
      await api.patch(`/page-settings/${key}`, { enabled })
      await load()
    } catch (err) {
      setError(errorMessage(err, 'Failed to update page setting'))
    } finally {
      setSavingKey(null)
    }
  }

  const categories = Array.from(new Set((settings || []).map((s) => s.category))).sort()

  const filtered = (settings || []).filter((s) => {
    const term = search.trim().toLowerCase()
    const matchesTerm =
      !term ||
      s.page_name.toLowerCase().includes(term) ||
      s.page_key.toLowerCase().includes(term) ||
      s.route_path.toLowerCase().includes(term) ||
      s.description.toLowerCase().includes(term)
    const matchesCategory = !category || s.category === category
    return matchesTerm && matchesCategory
  })

  return (
    <div>
      <PageHeader
        title="Page Visibility Management"
        subtitle="Control which staff modules are available in navigation and direct URL access"
      />
      {error && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      <Card className="mb-6">
        <div className="grid gap-3 p-5 sm:grid-cols-3">
          <Field label="Search">
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Page, route, description..." />
          </Field>
          <Field label="Category">
            <Select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">All categories</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </Field>
          <div className="flex items-end">
            <Button variant="secondary" onClick={load}>Refresh</Button>
          </div>
        </div>
      </Card>

      {!settings ? (
        <Spinner label="Loading page settings..." />
      ) : filtered.length === 0 ? (
        <EmptyState message="No page settings found" />
      ) : (
        <Card>
          <Table headers={['Page / Module', 'Route', 'Category', 'Status', 'Last Updated', 'Toggle']}>
            {filtered.map((s) => (
              <tr key={s.page_key} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-800 dark:text-slate-100">{s.page_name}</div>
                  <div className="font-mono text-[11px] text-slate-400 dark:text-slate-500">{s.page_key}</div>
                  {s.description && <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{s.description}</div>}
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-600 dark:text-slate-300">{s.route_path}</td>
                <td className="px-4 py-3">
                  <Badge color="blue">{s.category}</Badge>
                </td>
                <td className="px-4 py-3">
                  <Badge color={s.enabled ? 'green' : 'red'}>{s.enabled ? 'Enabled' : 'Disabled'}</Badge>
                </td>
                <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                  {s.last_updated_by && <div className="font-medium text-slate-700 dark:text-slate-200">{s.last_updated_by}</div>}
                  <div>{new Date(s.last_updated_at).toLocaleString()}</div>
                </td>
                <td className="px-4 py-3">
                  <label className="inline-flex cursor-pointer items-center gap-2">
                    <input
                      type="checkbox"
                      checked={s.enabled}
                      disabled={savingKey === s.page_key}
                      onChange={(e) => toggle(s.page_key, e.target.checked)}
                      className="h-5 w-9 appearance-none rounded-full bg-slate-200 checked:bg-emerald-600 transition-colors cursor-pointer disabled:opacity-50"
                    />
                    <span className="text-xs font-semibold text-slate-600">{savingKey === s.page_key ? 'Saving...' : s.enabled ? 'ON' : 'OFF'}</span>
                  </label>
                </td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
    </div>
  )
}
