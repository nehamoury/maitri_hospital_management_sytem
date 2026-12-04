import { Button } from '@/components/ui'
import { Download, Printer, FileSpreadsheet, FileText } from 'lucide-react'
import type { ReportFilters } from '@/lib/api'
import { reportsApi } from '@/lib/api'
import { toast } from 'sonner'
import { useState } from 'react'
import { useCan } from '@/lib/can'

interface ExportButtonsProps {
  reportType: string
  filters: ReportFilters
}

export function ExportButtons({ reportType, filters }: ExportButtonsProps) {
  const { can } = useCan()
  const [isExporting, setIsExporting] = useState<string | null>(null)
  if (!can('reports.export')) return null

  const handleExport = async (format: string) => {
    try {
      setIsExporting(format)
      await reportsApi.exportReport(reportType, format, filters)
      if (format !== 'print') {
        toast.success(`Exported as ${format.toUpperCase()}`)
      }
    } catch (err: any) {
      toast.error(err.message || 'Export failed')
    } finally {
      setIsExporting(null)
    }
  }

  return (
    <div className="grid grid-cols-4 sm:flex sm:flex-wrap gap-1.5 sm:gap-2 w-full sm:w-auto">
      <Button
        variant="secondary"
        onClick={() => handleExport('csv')}
        disabled={isExporting !== null}
        className="h-9 px-2.5 sm:px-3.5 justify-center text-xs font-semibold gap-1.5 border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100 dark:border-sky-800/80 dark:bg-sky-950/40 dark:text-sky-300 dark:hover:bg-sky-900/50"
      >
        <FileText size={14} className="shrink-0" />
        <span>CSV</span>
      </Button>
      <Button
        variant="secondary"
        onClick={() => handleExport('excel')}
        disabled={isExporting !== null}
        className="h-9 px-2.5 sm:px-3.5 justify-center text-xs font-semibold gap-1.5 border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800/80 dark:bg-emerald-950/40 dark:text-emerald-300 dark:hover:bg-emerald-900/50"
      >
        <FileSpreadsheet size={14} className="shrink-0" />
        <span>Excel</span>
      </Button>
      <Button
        variant="secondary"
        onClick={() => handleExport('pdf')}
        disabled={isExporting !== null}
        className="h-9 px-2.5 sm:px-3.5 justify-center text-xs font-semibold gap-1.5 border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-800/80 dark:bg-rose-950/40 dark:text-rose-300 dark:hover:bg-rose-900/50"
      >
        <Download size={14} className="shrink-0" />
        <span>PDF</span>
      </Button>
      <Button
        variant="secondary"
        onClick={() => handleExport('print')}
        disabled={isExporting !== null}
        className="h-9 px-2.5 sm:px-3.5 justify-center text-xs font-semibold gap-1.5 border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800/80 dark:bg-indigo-950/40 dark:text-indigo-300 dark:hover:bg-indigo-900/50"
      >
        <Printer size={14} className="shrink-0" />
        <span>Print</span>
      </Button>
    </div>
  )
}
