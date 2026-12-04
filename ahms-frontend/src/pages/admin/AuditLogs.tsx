import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { api, errorMessage } from '../../lib/api'
import { Card, Table, EmptyState, Spinner, PageHeader, Input, Select } from '../../components/ui'

interface AuditEntry {
  id: string
  user_id: string
  user_name: string
  action: string
  entity_type: string
  entity_id: string
  ip_address: string
  created_at: string
}

export default function AuditLogs() {
  const [logs, setLogs] = useState<AuditEntry[] | null>(null)
  const [error, setError] = useState('')
  const [entity, setEntity] = useState('')
  const [entityId, setEntityId] = useState('')
  const [userId, setUserId] = useState('')
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 15

  useEffect(() => {
    setPage(1)
  }, [entity, entityId, userId])

  useEffect(() => {
    const params: Record<string, string> = {}
    if (entity) params.entity = entity
    if (entityId) params.id = entityId
    if (userId) params.user = userId
    api
      .get<{ data: AuditEntry[] }>('/audit-logs', { params })
      .then((res) => setLogs(res.data.data))
      .catch((err) => setError(errorMessage(err, 'Failed to load audit logs')))
  }, [entity, entityId, userId])

  const actionColor = (a: string) =>
    a.startsWith('auth') ? 'bg-purple-100 text-purple-700' : a.includes('.create') ? 'bg-emerald-100 text-emerald-800' : a.includes('.update') || a.includes('_status') || a.includes('.payment') ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-700'

  return (
    <div>
      <PageHeader title="Audit Logs" subtitle="Trail of all system changes" />
      {error && <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      <Card className="mb-4">
        <div className="grid gap-3 p-4 sm:grid-cols-3">
          <Select
            value={entity}
            onChange={(e) => {
              setEntity(e.target.value)
              setEntityId('')
            }}
          >
            <option value="">All entity types</option>
            {['patient', 'appointment', 'encounter', 'consultation', 'prescription', 'referral', 'inventory', 'bill'].map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>
          <Input placeholder="Entity ID" value={entityId} onChange={(e) => setEntityId(e.target.value)} disabled={!entity} />
          <Input placeholder="User ID" value={userId} onChange={(e) => setUserId(e.target.value)} />
        </div>
      </Card>

      <Card>
        {!logs ? (
          <Spinner label="Loading audit logs..." />
        ) : logs.length === 0 ? (
          <EmptyState message="No audit entries found" />
        ) : (() => {
          const totalPages = Math.max(1, Math.ceil(logs.length / PAGE_SIZE))
          const currentPage = Math.min(page, totalPages)
          const pageLogs = logs.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
          return (
            <>
              <Table headers={['Time', 'User', 'Action', 'Entity', 'IP']}>
                {pageLogs.map((l) => (
                  <tr key={l.id} className="hover:bg-muted/40 transition-colors">
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{new Date(l.created_at).toLocaleString()}</td>
                    <td className="px-4 py-3 font-medium text-foreground">{l.user_name}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${actionColor(l.action)}`}>
                        {l.action}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {l.entity_type}
                      {l.entity_id && <span className="ml-1 font-mono text-xs text-muted-foreground/70">{l.entity_id.slice(0, 8)}</span>}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{l.ip_address}</td>
                  </tr>
                ))}
              </Table>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-3 text-xs text-muted-foreground">
                <span>
                  Showing{' '}
                  <strong className="text-foreground">
                    {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, logs.length)}
                  </strong>{' '}
                  of <strong className="text-foreground">{logs.length}</strong> entries
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-2.5 font-semibold text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Prev
                  </button>
                  <span className="px-2 font-semibold text-foreground">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-border bg-card px-2.5 font-semibold text-foreground hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </>
          )
        })()}
      </Card>
    </div>
  )
}
