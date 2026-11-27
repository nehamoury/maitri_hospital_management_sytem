import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api, errorMessage } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useCan } from '../lib/can'
import { Badge, Button, Card, EmptyState, Input, Spinner } from './ui'
import {
  FileText,
  Upload,
  Eye,
  Download,
  Trash2,
  X,
  AlertCircle,
  RefreshCw,
  Image as ImageIcon,
  FileCheck2,
  Search,
  Plus,
} from 'lucide-react'
import { toast } from 'sonner'

export interface PatientDocumentItem {
  id: string
  patient_id: string
  doc_type: string
  notes?: string
  file_name: string
  file_path: string
  file_type: string
  file_size: number
  uploaded_by: string
  created_at: string
}

export const DOCUMENT_CATEGORIES = [
  { value: 'DOCTOR_SLIP', label: 'Doctor Slip / Prescription' },
  { value: 'REPORT', label: 'Laboratory Report' },
  { value: 'IMAGING_REPORT', label: 'Imaging Report' },
  { value: 'CONSENT', label: 'Consent Form' },
  { value: 'ID_PROOF', label: 'ID Proof' },
  { value: 'DISCHARGE', label: 'Discharge Summary' },
  { value: 'OTHER', label: 'Other' },
] as const

const MAX_FILE_BYTES = 10 * 1024 * 1024 // 10 MB
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
const ALLOWED_EXT = /\.(jpe?g|png|webp|pdf)$/i

function categoryLabel(docType: string): string {
  const found = DOCUMENT_CATEGORIES.find((c) => c.value === docType)
  if (found) return found.label
  if (docType === 'REFERRAL') return 'Referral Letter'
  return docType.replace(/_/g, ' ')
}

function categoryBadgeColor(docType: string): 'teal' | 'blue' | 'amber' | 'green' | 'purple' | 'slate' {
  switch (docType) {
    case 'DOCTOR_SLIP':
      return 'green'
    case 'REPORT':
      return 'blue'
    case 'IMAGING_REPORT':
      return 'purple'
    case 'CONSENT':
    case 'ID_PROOF':
      return 'amber'
    default:
      return 'slate'
  }
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB'
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function isImageDoc(doc: PatientDocumentItem): boolean {
  return doc.file_type?.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(doc.file_name)
}

function isPdfDoc(doc: PatientDocumentItem): boolean {
  return doc.file_type === 'application/pdf' || /\.pdf$/i.test(doc.file_name)
}

interface PatientDocumentsTabProps {
  patientId: string
  defaultDocType?: string
  subtitle?: string
  onCountChange?: (count: number) => void
}

export function PatientDocumentsTab({
  patientId,
  defaultDocType = 'DOCTOR_SLIP',
  subtitle = 'Doctor slips, prescriptions, lab reports, imaging scans, consent forms, and ID proofs.',
  onCountChange,
}: PatientDocumentsTabProps) {
  const { user } = useAuth()
  const { can } = useCan()

  const canUpload = can('patient.update')
  const canDelete =
    can('patient.update') &&
    user?.role_name !== 'NURSE' &&
    user?.role_name !== 'RECEPTIONIST'

  const [docs, setDocs] = useState<PatientDocumentItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('ALL')
  const [searchQuery, setSearchQuery] = useState('')

  // Upload modal state
  const [uploadOpen, setUploadOpen] = useState(false)
  const [selFile, setSelFile] = useState<File | null>(null)
  const [docType, setDocType] = useState(defaultDocType)
  const [notes, setNotes] = useState('')
  const [dragActive, setDragActive] = useState(false)
  const [fileError, setFileError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  // Preview modal state
  const [previewDoc, setPreviewDoc] = useState<PatientDocumentItem | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<PatientDocumentItem | null>(null)
  const [deleting, setDeleting] = useState(false)

  const loadDocs = useCallback(async () => {
    if (!patientId) return
    setLoading(true)
    setError('')
    try {
      const res = await api.get<{ data: PatientDocumentItem[] }>(`/patients/${patientId}/documents`)
      const list = res.data.data || []
      setDocs(list)
    } catch (err) {
      setError(errorMessage(err, 'Failed to load patient documents'))
    } finally {
      setLoading(false)
    }
  }, [patientId])

  useEffect(() => {
    if (!loading) {
      onCountChange?.(docs.length)
    }
  }, [docs.length, loading, onCountChange])

  useEffect(() => {
    void loadDocs()
  }, [loadDocs])

  // Cleanup preview blob URL on unmount or change
  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl)
    }
  }, [previewUrl])

  const filteredDocs = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    return docs.filter((d) => {
      if (categoryFilter !== 'ALL' && d.doc_type !== categoryFilter) return false
      if (!q) return true
      return (
        d.file_name?.toLowerCase().includes(q) ||
        d.notes?.toLowerCase().includes(q) ||
        categoryLabel(d.doc_type).toLowerCase().includes(q) ||
        d.uploaded_by?.toLowerCase().includes(q)
      )
    })
  }, [docs, categoryFilter, searchQuery])

  const validateAndSelectFile = (file: File | null) => {
    setFileError('')
    if (!file) {
      setSelFile(null)
      return
    }
    const validMime = file.type ? ALLOWED_MIME.has(file.type) : false
    const validExt = ALLOWED_EXT.test(file.name)
    if (!validMime && !validExt) {
      setSelFile(null)
      setFileError('Unsupported file format. Only JPG, PNG, WEBP, or PDF files are allowed.')
      return
    }
    if (file.size === 0) {
      setSelFile(null)
      setFileError('The selected file is empty.')
      return
    }
    if (file.size > MAX_FILE_BYTES) {
      setSelFile(null)
      setFileError(`File size (${formatBytes(file.size)}) exceeds the 10 MB limit.`)
      return
    }
    setSelFile(file)
  }

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selFile) {
      setFileError('Please select a file to upload.')
      return
    }
    setUploading(true)
    setUploadProgress(0)
    setFileError('')
    try {
      const fd = new FormData()
      fd.append('file', selFile)
      fd.append('doc_type', docType)
      if (notes.trim()) fd.append('notes', notes.trim())

      const res = await api.post<{ data: PatientDocumentItem }>(
        `/patients/${patientId}/documents`,
        fd,
        {
          headers: { 'Content-Type': 'multipart/form-data' },
          onUploadProgress: (evt) => {
            if (evt.total) {
              setUploadProgress(Math.round((evt.loaded * 100) / evt.total))
            }
          },
        }
      )
      const created = res.data.data
      setDocs((prev) => [created, ...prev])
      toast.success('Document uploaded successfully')
      setUploadOpen(false)
      setSelFile(null)
      setNotes('')
      setDocType(defaultDocType)
      setUploadProgress(0)
    } catch (err) {
      const msg = errorMessage(err, 'Failed to upload document')
      setFileError(msg)
      toast.error(msg)
    } finally {
      setUploading(false)
    }
  }

  const handlePreview = async (doc: PatientDocumentItem) => {
    setPreviewDoc(doc)
    setPreviewLoading(true)
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
      setPreviewUrl(null)
    }
    try {
      const res = await api.get(`/patients/${patientId}/documents/${doc.id}?inline=1`, {
        responseType: 'blob',
      })
      const blob = new Blob([res.data], { type: doc.file_type || 'application/octet-stream' })
      setPreviewUrl(URL.createObjectURL(blob))
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to load document preview'))
      setPreviewDoc(null)
    } finally {
      setPreviewLoading(false)
    }
  }

  const closePreview = () => {
    setPreviewDoc(null)
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl)
      setPreviewUrl(null)
    }
  }

  const handleDownload = async (doc: PatientDocumentItem) => {
    try {
      const res = await api.get(`/patients/${patientId}/documents/${doc.id}`, {
        responseType: 'blob',
      })
      const url = URL.createObjectURL(res.data as Blob)
      const a = document.createElement('a')
      a.href = url
      a.download = doc.file_name
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      toast.error(errorMessage(err, 'Download failed'))
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await api.delete(`/patients/${patientId}/documents/${deleteTarget.id}`)
      setDocs((prev) => prev.filter((x) => x.id !== deleteTarget.id))
      toast.success(`Deleted "${deleteTarget.file_name}"`)
      setDeleteTarget(null)
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to delete document'))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border px-5 py-4">
          <div>
            <h2 className="text-base font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <FileText className="h-4 w-4 text-teal-600" />
              Patient Documents & Doctor Slips
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="secondary"
              className="h-9 px-3 text-xs"
              onClick={loadDocs}
              disabled={loading}
              title="Refresh documents"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </Button>
            {canUpload && (
              <Button
                className="h-9 px-4 text-xs"
                onClick={() => {
                  setFileError('')
                  setSelFile(null)
                  setDocType(defaultDocType)
                  setNotes('')
                  setUploadOpen(true)
                }}
              >
                <Plus className="h-3.5 w-3.5" />
                Upload Document
              </Button>
            )}
          </div>
        </div>

        {/* Filter Bar */}
        <div className="px-5 py-3 border-b border-border/60 bg-muted/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="h-9 rounded-xl border border-border bg-card px-3 text-xs font-medium text-slate-700 dark:text-slate-200 outline-none focus:border-teal-500"
            >
              <option value="ALL">All Categories ({docs.length})</option>
              {DOCUMENT_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
            <Input
              placeholder="Search filename, notes..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-8 py-1.5 text-xs h-9"
            />
          </div>
        </div>

        {/* Body: Loading / Error / Empty / Table */}
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-12 w-full rounded-xl bg-muted/50 animate-pulse"
              />
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center space-y-3">
            <div className="inline-flex items-center gap-2 text-sm text-red-600 font-medium">
              <AlertCircle className="h-4 w-4" />
              <span>{error}</span>
            </div>
            <div>
              <Button variant="secondary" className="text-xs h-8 px-3" onClick={loadDocs}>
                Retry
              </Button>
            </div>
          </div>
        ) : filteredDocs.length === 0 ? (
          <EmptyState
            message={
              docs.length === 0
                ? 'No documents or doctor slips uploaded yet for this patient.'
                : 'No documents match your filter.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm min-w-[700px]">
              <thead>
                <tr className="border-b border-border bg-muted/30 text-left">
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Document</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Category</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Size</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Uploaded By</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground">Date</th>
                  <th className="px-4 py-3 font-semibold text-muted-foreground text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredDocs.map((doc) => {
                  const isImg = isImageDoc(doc)
                  const isPdf = isPdfDoc(doc)
                  const badgeColor = categoryBadgeColor(doc.doc_type)
                  return (
                    <tr key={doc.id} className="hover:bg-muted/20 transition-colors">
                      <td className="px-4 py-3.5">
                        <div className="flex items-start gap-2.5">
                          <div className="h-8 w-8 rounded-lg bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0 mt-0.5">
                            {isImg ? <ImageIcon className="h-4 w-4" /> : <FileText className="h-4 w-4" />}
                          </div>
                          <div className="min-w-0">
                            <button
                              type="button"
                              onClick={() => (isImg || isPdf ? handlePreview(doc) : handleDownload(doc))}
                              className="font-semibold text-slate-800 dark:text-slate-100 hover:text-teal-700 hover:underline text-left truncate max-w-[260px] block cursor-pointer"
                            >
                              {doc.file_name}
                            </button>
                            {doc.notes && (
                              <p className="text-[11px] text-muted-foreground mt-0.5 truncate max-w-[280px]" title={doc.notes}>
                                {doc.notes}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <Badge color={badgeColor === 'teal' ? 'blue' : badgeColor}>
                          {categoryLabel(doc.doc_type)}
                        </Badge>
                      </td>
                      <td className="px-4 py-3.5 text-muted-foreground whitespace-nowrap">
                        {formatBytes(doc.file_size)}
                      </td>
                      <td className="px-4 py-3.5 text-muted-foreground">
                        {doc.uploaded_by || '-'}
                      </td>
                      <td className="px-4 py-3.5 text-muted-foreground whitespace-nowrap">
                        {new Date(doc.created_at).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          {(isImg || isPdf) && (
                            <button
                              type="button"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-teal-50 hover:text-teal-700 dark:text-slate-300 dark:hover:bg-teal-950/50 transition-colors cursor-pointer"
                              onClick={() => handlePreview(doc)}
                              title="Preview"
                            >
                              <Eye className="h-4 w-4" />
                            </button>
                          )}
                          <button
                            type="button"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 hover:bg-teal-50 hover:text-teal-700 dark:text-slate-300 dark:hover:bg-teal-950/50 transition-colors cursor-pointer"
                            onClick={() => handleDownload(doc)}
                            title="Download"
                          >
                            <Download className="h-4 w-4" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-rose-500 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                              onClick={() => setDeleteTarget(doc)}
                              title="Delete"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* MODAL: Upload Document */}
      {uploadOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-border pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-800 dark:text-slate-100">
                  Upload Patient Document / Doctor Slip
                </h3>
                <p className="text-xs text-muted-foreground">
                  JPG, PNG, WEBP, or PDF up to 10 MB
                </p>
              </div>
              <button
                type="button"
                onClick={() => !uploading && setUploadOpen(false)}
                className="text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
                  Document Category
                </label>
                <select
                  value={docType}
                  onChange={(e) => setDocType(e.target.value)}
                  className="w-full rounded-xl border border-border bg-muted/30 px-3 py-2.5 text-sm outline-none focus:border-teal-500"
                >
                  {DOCUMENT_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Drag and drop zone */}
              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
                  Select File *
                </label>
                <div
                  onDragOver={(e) => {
                    e.preventDefault()
                    setDragActive(true)
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault()
                    setDragActive(false)
                    validateAndSelectFile(e.dataTransfer.files?.[0] || null)
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`rounded-2xl border-2 border-dashed p-6 text-center cursor-pointer transition-all ${
                    dragActive
                      ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/30'
                      : 'border-border bg-muted/20 hover:border-teal-400 hover:bg-muted/40'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) => validateAndSelectFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                  {selFile ? (
                    <div className="flex flex-col items-center gap-1.5">
                      <FileCheck2 className="h-8 w-8 text-emerald-600" />
                      <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                        {selFile.name}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {formatBytes(selFile.size)} • Click or drop to replace
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center gap-1.5">
                      <Upload className="h-8 w-8 text-teal-600" />
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                        Drag & drop file here, or <span className="text-teal-700 underline">browse</span>
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Supports JPG, PNG, WEBP, PDF (Max 10 MB)
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {fileError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{fileError}</span>
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1 block">
                  Notes (Optional)
                </label>
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Dr. Rashmi handwritten OPD slip, Blood CBC report..."
                />
              </div>

              {uploading && (
                <div className="space-y-1">
                  <div className="flex justify-between text-[11px] text-muted-foreground">
                    <span>Uploading...</span>
                    <span>{uploadProgress}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full bg-teal-600 transition-all duration-200"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
                <Button
                  type="button"
                  variant="secondary"
                  className="text-xs"
                  onClick={() => setUploadOpen(false)}
                  disabled={uploading}
                >
                  Cancel
                </Button>
                <Button type="submit" className="text-xs" disabled={uploading || !selFile}>
                  {uploading ? 'Uploading...' : 'Upload Document'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Document Preview */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs">
          <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-border bg-card shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-border px-5 py-3.5">
              <div className="min-w-0">
                <h3 className="font-bold text-sm text-slate-800 dark:text-slate-100 truncate">
                  {previewDoc.file_name}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {categoryLabel(previewDoc.doc_type)} • {formatBytes(previewDoc.file_size)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  variant="secondary"
                  className="h-8 px-3 text-xs"
                  onClick={() => handleDownload(previewDoc)}
                >
                  <Download className="h-3.5 w-3.5" /> Download
                </Button>
                <button
                  type="button"
                  onClick={closePreview}
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto bg-slate-100 dark:bg-slate-950 flex items-center justify-center p-4 min-h-[360px]">
              {previewLoading ? (
                <Spinner label="Loading preview..." />
              ) : previewUrl ? (
                isImageDoc(previewDoc) ? (
                  <img
                    src={previewUrl}
                    alt={previewDoc.file_name}
                    className="max-h-[72vh] max-w-full rounded-lg object-contain shadow-md"
                  />
                ) : (
                  <iframe
                    src={previewUrl}
                    title={previewDoc.file_name}
                    className="w-full h-[72vh] rounded-lg border border-border bg-white"
                  />
                )
              ) : (
                <p className="text-xs text-muted-foreground">Preview unavailable.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Delete Confirmation */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-border bg-card p-6 shadow-2xl space-y-4">
            <h3 className="font-bold text-base text-slate-800 dark:text-slate-100">
              Delete Document?
            </h3>
            <p className="text-xs text-muted-foreground">
              Are you sure you want to permanently delete{' '}
              <strong className="text-slate-800 dark:text-slate-100">{deleteTarget.file_name}</strong>?
              This action cannot be undone.
            </p>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                className="text-xs"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                Cancel
              </Button>
              <Button
                variant="danger"
                className="text-xs"
                onClick={confirmDelete}
                disabled={deleting}
              >
                {deleting ? 'Deleting...' : 'Delete Document'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
