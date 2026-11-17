import { useEffect, useState } from 'react'
import { api, errorMessage } from '../../lib/api'
import { Can } from '../../lib/can'
import { Card, CardHeader, Badge, Table, EmptyState, Spinner } from '../../components/ui'

interface LowStockAlert {
  medicine_id: string
  medicine_name: string
  unit: string
  stock_qty: number
  low_stock_threshold: number
  reorder_level: number
  out_of_stock: boolean
}

interface ExpiryAlert {
  medicine_id: string
  medicine_name: string
  batch_id: string
  batch_number: string
  expiry_date: string
  remaining_qty: number
  days_to_expiry: number
  already_expired: boolean
}

interface StockAlerts {
  out_of_stock: LowStockAlert[]
  low_stock: LowStockAlert[]
  expired: ExpiryAlert[]
  near_expiry: ExpiryAlert[]
}

export default function PharmacyAlerts({ onReceive }: { onReceive?: (medicineId: string) => void }) {
  const [alerts, setAlerts] = useState<StockAlerts | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .get<{ data: StockAlerts }>('/medicines/alerts')
      .then((res) => setAlerts(res.data.data))
      .catch((err) => setError(errorMessage(err, 'Failed to load alerts')))
  }, [])

  if (error) return <div className="mb-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>
  if (!alerts) return <Spinner label="Loading alerts..." />

  const total =
    alerts.out_of_stock.length + alerts.low_stock.length + alerts.expired.length + alerts.near_expiry.length

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-4">
        <SummaryCard label="Out of Stock" count={alerts.out_of_stock.length} tone="red" />
        <SummaryCard label="Low Stock" count={alerts.low_stock.length} tone="amber" />
        <SummaryCard label="Expired Batches" count={alerts.expired.length} tone="red" />
        <SummaryCard label="Near Expiry" count={alerts.near_expiry.length} tone="amber" />
      </div>

      {total === 0 ? (
        <Card>
          <div className="p-6">
            <EmptyState message="No stock or expiry alerts — everything looks healthy." />
          </div>
        </Card>
      ) : (
        <>
          {(alerts.out_of_stock.length > 0 || alerts.low_stock.length > 0) && (
            <Card>
              <CardHeader title="Stock Alerts" subtitle="Medicines at or below their threshold" />
              <Table headers={['Medicine', 'In Stock', 'Min Stock', 'Reorder Level', 'Status', 'Action']}>
                {[...alerts.out_of_stock, ...alerts.low_stock].map((m) => (
                  <tr key={m.medicine_id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-800">{m.medicine_name}</td>
                    <td className="px-4 py-3 text-slate-700">
                      {m.stock_qty} {m.unit}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{m.low_stock_threshold}</td>
                    <td className="px-4 py-3 text-slate-600">{m.reorder_level || '—'}</td>
                    <td className="px-4 py-3">
                      <Badge color={m.out_of_stock ? 'red' : 'amber'}>{m.out_of_stock ? 'OUT OF STOCK' : 'LOW'}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      {onReceive && (
                        <Can permission="pharmacy.stock">
                          <button onClick={() => onReceive(m.medicine_id)} className="text-sm font-medium text-emerald-700 hover:underline">
                            + Add stock
                          </button>
                        </Can>
                      )}
                    </td>
                  </tr>
                ))}
              </Table>
            </Card>
          )}

          {(alerts.expired.length > 0 || alerts.near_expiry.length > 0) && (
            <Card>
              <CardHeader title="Expiry Alerts" subtitle="Batches expired or expiring within 90 days" />
              <Table headers={['Medicine', 'Batch', 'Expiry', 'Remaining', 'Days Left', 'Status']}>
                {[...alerts.expired, ...alerts.near_expiry].map((b) => (
                  <tr key={b.batch_id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-medium text-slate-800">{b.medicine_name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-slate-500">{b.batch_number}</td>
                    <td className="px-4 py-3 text-sm">
                      <span className={b.already_expired ? 'text-red-600' : 'text-amber-600'}>{b.expiry_date}</span>
                    </td>
                    <td className="px-4 py-3 text-slate-700">{b.remaining_qty}</td>
                    <td className="px-4 py-3 text-slate-600">{b.days_to_expiry < 0 ? '—' : b.days_to_expiry}</td>
                    <td className="px-4 py-3">
                      <Badge color={b.already_expired ? 'red' : 'amber'}>{b.already_expired ? 'EXPIRED' : 'NEAR EXPIRY'}</Badge>
                    </td>
                  </tr>
                ))}
              </Table>
            </Card>
          )}
        </>
      )}
    </div>
  )
}

function SummaryCard({ label, count, tone }: { label: string; count: number; tone: 'red' | 'amber' }) {
  const toneClass = count === 0 ? 'text-slate-400' : tone === 'red' ? 'text-red-600' : 'text-amber-600'
  return (
    <Card>
      <div className="p-4">
        <div className={`text-2xl font-bold ${toneClass}`}>{count}</div>
        <div className="text-xs font-medium uppercase tracking-wide text-slate-500">{label}</div>
      </div>
    </Card>
  )
}
