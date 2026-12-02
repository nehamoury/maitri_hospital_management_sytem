import { useState, useEffect, useMemo } from 'react'
import { labApi } from '@/lib/api'
import type { LabCategory, LabTest } from '@/lib/api'
import { toast } from 'sonner'
import {
  Search,
  Plus,
  Edit2,
  Eye,
  RefreshCw,
  X,
  Check,
  CheckSquare,
  Square,
  Building2,
  CalendarPlus,
  Download,
  AlertCircle,
  ChevronLeft,
  ChevronRight
} from 'lucide-react'

type TurnaroundUnit = 'MINUTES' | 'HOURS' | 'DAYS'

const MAX_TURNAROUND_MINUTES = 365 * 24 * 60

const toTurnaroundMinutes = (value: number, unit: TurnaroundUnit): number => {
  if (!Number.isFinite(value) || value <= 0) return 0
  const mult = unit === 'DAYS' ? 1440 : unit === 'HOURS' ? 60 : 1
  return Math.round(value * mult)
}

const fromTurnaroundMinutes = (
  minutes?: number,
  fallbackHours?: number
): { value: number; unit: TurnaroundUnit } => {
  const total = minutes && minutes > 0 ? minutes : (fallbackHours && fallbackHours > 0 ? fallbackHours * 60 : 1440)
  if (total >= 1440 && total % 1440 === 0) {
    return { value: total / 1440, unit: 'DAYS' }
  }
  if (total >= 60 && total % 60 === 0) {
    return { value: total / 60, unit: 'HOURS' }
  }
  return { value: total, unit: 'MINUTES' }
}

const formatTurnaroundDuration = (minutes?: number, fallbackHours?: number): string => {
  const { value, unit } = fromTurnaroundMinutes(minutes, fallbackHours)
  if (unit === 'DAYS') return `${value} ${value === 1 ? 'day' : 'days'}`
  if (unit === 'HOURS') return `${value} ${value === 1 ? 'hr' : 'hrs'}`
  return `${value} min`
}

interface TestFormState {
  category_id: string
  name: string
  code: string
  sample_type: string
  method: string
  unit: string
  reference_range_male: string
  reference_range_female: string
  reference_range_child: string
  turnaround_value: number
  turnaround_unit: TurnaroundUnit
  cost: number
}

const emptyTestForm: TestFormState = {
  category_id: '',
  name: '',
  code: '',
  sample_type: 'Blood',
  method: 'Automated Analyzer',
  unit: '',
  reference_range_male: '',
  reference_range_female: '',
  reference_range_child: '',
  turnaround_value: 24,
  turnaround_unit: 'HOURS',
  cost: 0,
}

interface Props {
  onBookTest?: (test: LabTest) => void
}

export function TestMasterList({ onBookTest }: Props) {
  const [categories, setCategories] = useState<LabCategory[]>([])
  const [tests, setTests] = useState<LabTest[]>([])
  const [loading, setLoading] = useState(true)

  // Filters
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('ALL')
  const [selectedSampleType, setSelectedSampleType] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL')

  // Selection
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  // Pagination (10 items per page as requested: "1 se 10 ke beach me")
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)

  // Modals
  const [showTestModal, setShowTestModal] = useState(false)
  const [editingTest, setEditingTest] = useState<LabTest | null>(null)
  const [testForm, setTestForm] = useState<TestFormState>(emptyTestForm)
  const [viewingTest, setViewingTest] = useState<LabTest | null>(null)

  const [showCatModal, setShowCatModal] = useState(false)
  const [catForm, setCatForm] = useState({ name: '', code: '', description: '' })
  const [saving, setSaving] = useState(false)

  // Load Data
  const loadData = async () => {
    setLoading(true)
    try {
      const [catsRes, testsRes] = await Promise.all([
        labApi.listCategories(false),
        labApi.listTests(undefined, false),
      ])
      if (catsRes.data.success) setCategories(catsRes.data.data)
      if (testsRes.data.success) setTests(testsRes.data.data)
    } catch {
      toast.error('Failed to load test catalog')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  // Map category ID to Category Object
  const categoriesMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories])

  // Extract unique sample types for dropdown
  const sampleTypes = useMemo(() => {
    const set = new Set<string>()
    tests.forEach((t) => {
      if (t.sample_type) set.add(t.sample_type)
    })
    return Array.from(set)
  }, [tests])

  // Filtered Tests
  const filteredTests = useMemo(() => {
    return tests.filter((t) => {
      // Search by name or code
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const matchName = t.name.toLowerCase().includes(q)
        const matchCode = t.code.toLowerCase().includes(q)
        const cat = categoriesMap.get(t.category_id)
        const matchCat = cat?.name.toLowerCase().includes(q)
        const matchSample = t.sample_type?.toLowerCase().includes(q)
        if (!matchName && !matchCode && !matchCat && !matchSample) return false
      }

      // Category filter
      if (selectedCategory !== 'ALL' && t.category_id !== selectedCategory) {
        return false
      }

      // Sample type filter
      if (selectedSampleType !== 'ALL' && t.sample_type !== selectedSampleType) {
        return false
      }

      // Status filter
      if (statusFilter === 'ACTIVE' && !t.is_active) return false
      if (statusFilter === 'INACTIVE' && t.is_active) return false

      return true
    })
  }, [tests, searchQuery, selectedCategory, selectedSampleType, statusFilter, categoriesMap])

  // Reset pagination to page 1 whenever filters change
  useEffect(() => {
    setCurrentPage(1)
  }, [searchQuery, selectedCategory, selectedSampleType, statusFilter, pageSize])

  // Pagination slice
  const totalPages = Math.max(1, Math.ceil(filteredTests.length / pageSize))
  const startIndex = (currentPage - 1) * pageSize
  const endIndex = Math.min(startIndex + pageSize, filteredTests.length)
  const paginatedTests = useMemo(() => {
    return filteredTests.slice(startIndex, startIndex + pageSize)
  }, [filteredTests, startIndex, pageSize])

  // Page selection helper
  const isPageSelected =
    paginatedTests.length > 0 && paginatedTests.every((t) => selectedIds.has(t.id))

  const toggleSelectPage = () => {
    const next = new Set(selectedIds)
    if (isPageSelected) {
      paginatedTests.forEach((t) => next.delete(t.id))
    } else {
      paginatedTests.forEach((t) => next.add(t.id))
    }
    setSelectedIds(next)
  }

  const toggleSelectRow = (id: string) => {
    const next = new Set(selectedIds)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelectedIds(next)
  }

  // Submit test (create or edit)
  const handleSaveTest = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!testForm.name || !testForm.code || !testForm.category_id) {
      toast.error('Please fill required fields (Name, Code, Category)')
      return
    }

    const turnaroundMinutes = toTurnaroundMinutes(testForm.turnaround_value, testForm.turnaround_unit)
    if (turnaroundMinutes <= 0 || turnaroundMinutes > MAX_TURNAROUND_MINUTES) {
      toast.error('Turnaround duration must be positive and at most 365 days')
      return
    }

    const payload = {
      category_id: testForm.category_id,
      name: testForm.name,
      code: testForm.code,
      sample_type: testForm.sample_type,
      method: testForm.method,
      unit: testForm.unit,
      reference_range_male: testForm.reference_range_male,
      reference_range_female: testForm.reference_range_female,
      reference_range_child: testForm.reference_range_child,
      turnaround_minutes: turnaroundMinutes,
      turnaround_hours: Math.max(1, Math.ceil(turnaroundMinutes / 60)),
      cost: testForm.cost,
    }

    setSaving(true)
    try {
      if (editingTest) {
        await labApi.updateTest(editingTest.id, payload)
        toast.success(`Test "${testForm.name}" updated successfully`)
      } else {
        await labApi.createTest(payload)
        toast.success(`Test "${testForm.name}" created in catalog`)
      }
      setShowTestModal(false)
      setEditingTest(null)
      setTestForm(emptyTestForm)
      await loadData()
    } catch {
      toast.error('Failed to save test to catalog')
    } finally {
      setSaving(false)
    }
  }

  // Toggle test active status
  const handleToggleStatus = async (test: LabTest) => {
    try {
      await labApi.updateTest(test.id, { is_active: !test.is_active })
      toast.success(`Test marked as ${!test.is_active ? 'Active' : 'Inactive'}`)
      await loadData()
    } catch {
      toast.error('Failed to update status')
    }
  }

  // Submit new category
  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!catForm.name || !catForm.code) {
      toast.error('Please enter category name and code')
      return
    }
    setSaving(true)
    try {
      await labApi.createCategory(catForm)
      toast.success('Category created successfully')
      setShowCatModal(false)
      setCatForm({ name: '', code: '', description: '' })
      await loadData()
    } catch {
      toast.error('Failed to create category')
    } finally {
      setSaving(false)
    }
  }

  // Export CSV
  const handleExportCSV = () => {
    if (filteredTests.length === 0) {
      toast.error('No tests to export')
      return
    }
    const headers = ['Code', 'Test Name', 'Category', 'Sample Type', 'Price (INR)', 'Turnaround Duration', 'Status']
    const rows = filteredTests.map((t) => [
      `"${t.code}"`,
      `"${t.name}"`,
      `"${categoriesMap.get(t.category_id)?.name || ''}"`,
      `"${t.sample_type || ''}"`,
      t.cost || 0,
      `"${formatTurnaroundDuration(t.turnaround_minutes, t.turnaround_hours)}"`,
      t.is_active ? 'Active' : 'Inactive',
    ])
    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `Lab_Test_Catalog_${new Date().toISOString().slice(0, 10)}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    toast.success('Catalog CSV exported successfully')
  }

  // Open Edit Test Modal
  const openEdit = (test: LabTest) => {
    setEditingTest(test)
    const parsed = fromTurnaroundMinutes(test.turnaround_minutes, test.turnaround_hours)
    setTestForm({
      category_id: test.category_id,
      name: test.name,
      code: test.code,
      sample_type: test.sample_type || 'Blood',
      method: test.method || 'Automated',
      unit: test.unit || '',
      reference_range_male: test.reference_range_male || '',
      reference_range_female: test.reference_range_female || '',
      reference_range_child: test.reference_range_child || '',
      turnaround_value: parsed.value,
      turnaround_unit: parsed.unit,
      cost: test.cost || 0,
    })
    setShowTestModal(true)
  }

  return (
    <div className="space-y-6">
      {/* ─── Main Test Catalog Card (Matching Cliniva Image) ───────────────── */}
      <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0F172A] shadow-xs overflow-hidden">
        {/* Top Control Bar matching Cliniva Reference Image */}
        <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 bg-slate-50/50 dark:bg-slate-900/40">
          {/* Search Box with Search Icon */}
          <div className="flex flex-1 items-center gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search test name, code, category, sample..."
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C44] pl-9 pr-8 py-2 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#25388c] transition-all"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Filter Dropdowns and Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            {/* Category Filter */}
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C44] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-[#25388c]"
            >
              <option value="ALL">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>

            {/* Sample Type Filter */}
            <select
              value={selectedSampleType}
              onChange={(e) => setSelectedSampleType(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C44] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-[#25388c]"
            >
              <option value="ALL">All Sample Types</option>
              {sampleTypes.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>

            {/* Status Filter */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C44] px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 outline-none focus:ring-2 focus:ring-[#25388c]"
            >
              <option value="ALL">All Status</option>
              <option value="ACTIVE">Active</option>
              <option value="INACTIVE">Inactive</option>
            </select>

            {/* Refresh Button */}
            <button
              onClick={loadData}
              disabled={loading}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              title="Refresh Catalog"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>

            {/* Export CSV Button */}
            <button
              onClick={handleExportCSV}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300"
              title="Export CSV"
            >
              <Download className="h-4 w-4" />
            </button>

            {/* Add Category Button */}
            <button
              onClick={() => setShowCatModal(true)}
              className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300"
            >
              + Category
            </button>

            {/* Add Test Primary Button (Matching green '+' in reference image) */}
            <button
              onClick={() => {
                setEditingTest(null)
                setTestForm(emptyTestForm)
                setShowTestModal(true)
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Add Test</span>
            </button>
          </div>
        </div>

        {/* ─── Cliniva Test Catalog Table (Exact Match to Reference Image) ─── */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-2.5 w-9 text-center">
                  <button onClick={toggleSelectPage} className="cursor-pointer text-slate-400 hover:text-slate-700">
                    {isPageSelected ? (
                      <CheckSquare className="h-4 w-4 text-[#25388c]" />
                    ) : (
                      <Square className="h-4 w-4" />
                    )}
                  </button>
                </th>
                <th className="py-3 px-2.5 xl:px-3">Code</th>
                <th className="py-3 px-2.5 xl:px-3">Test Name</th>
                <th className="py-3 px-2.5 xl:px-3">Category</th>
                <th className="py-3 px-2.5 xl:px-3">Department</th>
                <th className="py-3 px-2.5 xl:px-3">Sample Type</th>
                <th className="py-3 px-2.5 xl:px-3">Price</th>
                <th className="py-3 px-2.5 xl:px-3">Duration</th>
                <th className="py-3 px-2.5 xl:px-3">Status</th>
                <th className="py-3 px-2.5 xl:px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {loading && tests.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-16 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <RefreshCw className="h-6 w-6 animate-spin text-[#25388c]" />
                      <span className="text-xs font-semibold">Loading Test Catalog...</span>
                    </div>
                  </td>
                </tr>
              ) : filteredTests.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-16 text-center text-slate-500">
                    <div className="flex flex-col items-center justify-center gap-2">
                      <AlertCircle className="h-8 w-8 text-slate-400" />
                      <p className="text-sm font-semibold text-slate-800 dark:text-white">No Tests Found</p>
                      <p className="text-xs text-slate-400">No laboratory tests match the current search or filters.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedTests.map((test) => {
                  const cat = categoriesMap.get(test.category_id)
                  const isSelected = selectedIds.has(test.id)

                  // Suggested departments based on category
                  const dept =
                    cat?.name === 'Biochemistry'
                      ? 'Clinical Biochemistry'
                      : cat?.name === 'Haematology'
                      ? 'Hematology Lab'
                      : cat?.name === 'Urine Analysis'
                      ? 'Clinical Pathology'
                      : 'Diagnostic Lab'

                  return (
                    <tr
                      key={test.id}
                      className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors ${
                        isSelected ? 'bg-indigo-50/30 dark:bg-indigo-950/20' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <td className="py-3 px-2.5 text-center">
                        <button onClick={() => toggleSelectRow(test.id)} className="cursor-pointer text-slate-400 hover:text-slate-700">
                          {isSelected ? <CheckSquare className="h-4 w-4 text-[#25388c]" /> : <Square className="h-4 w-4" />}
                        </button>
                      </td>

                      {/* Code */}
                      <td className="py-3 px-2.5 xl:px-3 whitespace-nowrap">
                        <span className="font-mono text-xs font-bold text-slate-900 dark:text-white bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                          {test.code}
                        </span>
                      </td>

                      {/* Test Name */}
                      <td className="py-3 px-2.5 xl:px-3">
                        <span
                          onClick={() => setViewingTest(test)}
                          className="font-bold text-slate-900 dark:text-white hover:text-[#25388c] dark:hover:text-teal-400 cursor-pointer block"
                        >
                          {test.name}
                        </span>
                        {test.method && <span className="text-[11px] text-slate-400">{test.method}</span>}
                      </td>

                      {/* Category */}
                      <td className="py-3 px-2.5 xl:px-3">
                        <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {cat?.name || 'General Pathology'}
                        </span>
                      </td>

                      {/* Department */}
                      <td className="py-3 px-2.5 xl:px-3">
                        <span className="text-xs text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                          <Building2 className="h-3 w-3 shrink-0 text-slate-400" />
                          <span>{dept}</span>
                        </span>
                      </td>

                      {/* Sample Type */}
                      <td className="py-3 px-2.5 xl:px-3">
                        <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {test.sample_type || 'Blood'}
                        </span>
                      </td>

                      {/* Price */}
                      <td className="py-3 px-2.5 xl:px-3 whitespace-nowrap">
                        <span className="font-bold text-slate-900 dark:text-white">₹{test.cost}</span>
                      </td>

                      {/* Duration */}
                      <td className="py-3 px-2.5 xl:px-3 whitespace-nowrap text-xs text-slate-600 dark:text-slate-400">
                        {formatTurnaroundDuration(test.turnaround_minutes, test.turnaround_hours)}
                      </td>

                      {/* Status (Matching Cliniva: Active [green] / Inactive [orange]) */}
                      <td className="py-3 px-2.5 xl:px-3 whitespace-nowrap">
                        {test.is_active ? (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-bold bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                            Inactive
                          </span>
                        )}
                      </td>

                      {/* Actions (Matching Cliniva: View, Edit, Book/Toggle) */}
                      <td className="py-3 px-2.5 xl:px-3 text-right whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          {/* Book this test for a patient */}
                          {onBookTest && (
                            <button
                              onClick={() => onBookTest(test)}
                              className="p-1.5 text-teal-600 hover:text-teal-800 dark:text-teal-400 rounded-lg hover:bg-teal-50 dark:hover:bg-teal-950/50"
                              title="Book Test for Patient"
                            >
                              <CalendarPlus className="h-4 w-4" />
                            </button>
                          )}

                          {/* View details */}
                          <button
                            onClick={() => setViewingTest(test)}
                            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="View Test Details & Ranges"
                          >
                            <Eye className="h-4 w-4" />
                          </button>

                          {/* Edit test */}
                          <button
                            onClick={() => openEdit(test)}
                            className="p-1.5 text-slate-400 hover:text-[#25388c] dark:hover:text-teal-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                            title="Edit Test Parameters"
                          >
                            <Edit2 className="h-4 w-4" />
                          </button>

                          {/* Toggle Active status */}
                          <button
                            onClick={() => handleToggleStatus(test)}
                            className="p-1.5 text-slate-400 hover:text-amber-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold"
                            title={test.is_active ? 'Deactivate Test' : 'Activate Test'}
                          >
                            {test.is_active ? 'Disable' : 'Enable'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* ─── Pagination Bar ─── */}
        {filteredTests.length > 0 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 px-6 py-3.5 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 text-xs text-slate-600 dark:text-slate-400">
            <div className="flex items-center gap-3">
              <span>
                Showing <span className="font-bold text-slate-900 dark:text-white">{startIndex + 1}</span> to{' '}
                <span className="font-bold text-slate-900 dark:text-white">{endIndex}</span> of{' '}
                <span className="font-bold text-slate-900 dark:text-white">{filteredTests.length}</span> tests
              </span>
              <div className="hidden sm:flex items-center gap-1.5 pl-3 border-l border-slate-200 dark:border-slate-700">
                <span className="text-slate-400">Per page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value))}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2 py-1 font-semibold text-slate-700 dark:text-slate-200 focus:outline-hidden cursor-pointer"
                >
                  <option value={10}>10</option>
                  <option value={20}>20</option>
                  <option value={50}>50</option>
                </select>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Previous</span>
              </button>

              <div className="flex items-center gap-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter((page) => {
                    return page === 1 || page === totalPages || Math.abs(page - currentPage) <= 1
                  })
                  .reduce<(number | string)[]>((acc, page, idx, arr) => {
                    if (idx > 0 && typeof arr[idx - 1] === 'number' && (page as number) - (arr[idx - 1] as number) > 1) {
                      acc.push('...')
                    }
                    acc.push(page)
                    return acc
                  }, [])
                  .map((item, idx) =>
                    typeof item === 'string' ? (
                      <span key={`dots-${idx}`} className="px-1.5 text-slate-400 font-bold">
                        ...
                      </span>
                    ) : (
                      <button
                        key={item}
                        onClick={() => setCurrentPage(item)}
                        className={`min-w-8 h-8 px-2 rounded-lg font-bold transition-all text-xs cursor-pointer ${
                          currentPage === item
                            ? 'bg-[#25388c] text-white shadow-xs'
                            : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700'
                        }`}
                      >
                        {item}
                      </button>
                    )
                  )}
              </div>

              <button
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <span>Next</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ─── MODAL: VIEW TEST DETAILS ─────────────────────────────────────────── */}
      {viewingTest && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
              <div>
                <span className="font-mono text-xs font-bold bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300 px-2 py-0.5 rounded">
                  {viewingTest.code}
                </span>
                <h3 className="text-lg font-semibold text-slate-900 dark:text-white mt-1">{viewingTest.name}</h3>
              </div>
              <button onClick={() => setViewingTest(null)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="bg-slate-50 dark:bg-slate-900 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800">
                <span className="text-slate-400 uppercase font-semibold">Category</span>
                <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                  {categoriesMap.get(viewingTest.category_id)?.name || 'General'}
                </p>
              </div>
              <div className="bg-slate-50 dark:bg-slate-900 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800">
                <span className="text-slate-400 uppercase font-semibold">Sample Type</span>
                <p className="font-bold text-slate-900 dark:text-white mt-0.5">{viewingTest.sample_type || 'Blood'}</p>
              </div>
              <div className="bg-slate-50 dark:bg-slate-900 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800">
                <span className="text-slate-400 uppercase font-semibold">Test Price</span>
                <p className="font-bold text-slate-900 dark:text-white mt-0.5">₹{viewingTest.cost}</p>
              </div>
              <div className="bg-slate-50 dark:bg-slate-900 p-3 rounded-xl border border-slate-200/80 dark:border-slate-800">
                <span className="text-slate-400 uppercase font-semibold">Turnaround Time</span>
                <p className="font-bold text-slate-900 dark:text-white mt-0.5">
                  {formatTurnaroundDuration(viewingTest.turnaround_minutes, viewingTest.turnaround_hours)}
                </p>
              </div>
            </div>

            {/* Reference Ranges */}
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 bg-slate-50/50 dark:bg-slate-900/50 space-y-2">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">Biological Reference Ranges</h4>
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Male Reference:</span>
                  <span className="font-bold text-slate-900 dark:text-white">{viewingTest.reference_range_male || 'Normal range'} {viewingTest.unit}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Female Reference:</span>
                  <span className="font-bold text-slate-900 dark:text-white">{viewingTest.reference_range_female || 'Normal range'} {viewingTest.unit}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Child Reference:</span>
                  <span className="font-bold text-slate-900 dark:text-white">{viewingTest.reference_range_child || 'Normal range'} {viewingTest.unit}</span>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              {onBookTest && (
                <button
                  onClick={() => {
                    onBookTest(viewingTest)
                    setViewingTest(null)
                  }}
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-teal-600 hover:bg-teal-700 text-white flex items-center gap-1.5"
                >
                  <CalendarPlus className="h-4 w-4" /> Book for Patient
                </button>
              )}
              <button
                onClick={() => setViewingTest(null)}
                className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 text-slate-700 dark:text-slate-300"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ─── MODAL: ADD / EDIT TEST ─────────────────────────────────────────── */}
      {showTestModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 overflow-y-auto max-h-[90vh]">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
              <h3 className="text-lg font-semibold text-slate-900 dark:text-white">
                {editingTest ? `Edit Test: ${editingTest.name}` : 'Add New Laboratory Test to Catalog'}
              </h3>
              <button onClick={() => setShowTestModal(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTest} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Category <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={testForm.category_id}
                    onChange={(e) => setTestForm({ ...testForm, category_id: e.target.value })}
                    required
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#25388c]"
                  >
                    <option value="">— Select Category —</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Test Code <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={testForm.code}
                    onChange={(e) => setTestForm({ ...testForm, code: e.target.value.toUpperCase() })}
                    placeholder="e.g. CBC01, LFT01"
                    required
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white font-mono outline-none focus:ring-2 focus:ring-[#25388c]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Test Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={testForm.name}
                    onChange={(e) => setTestForm({ ...testForm, name: e.target.value })}
                    placeholder="e.g. Complete Blood Count (CBC)"
                    required
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#25388c]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Sample Type <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={testForm.sample_type}
                    onChange={(e) => setTestForm({ ...testForm, sample_type: e.target.value })}
                    placeholder="e.g. Whole Blood (EDTA), Serum, Urine"
                    required
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#25388c]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Unit of Measurement
                  </label>
                  <input
                    type="text"
                    value={testForm.unit}
                    onChange={(e) => setTestForm({ ...testForm, unit: e.target.value })}
                    placeholder="e.g. g/dL, mg/dL, U/L"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#25388c]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Price (₹) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    value={testForm.cost}
                    onChange={(e) => setTestForm({ ...testForm, cost: +e.target.value })}
                    min="0"
                    required
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#25388c]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Turnaround Duration
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      value={testForm.turnaround_value}
                      onChange={(e) => setTestForm({ ...testForm, turnaround_value: +e.target.value })}
                      min="1"
                      step="1"
                      required
                      className="w-1/2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#25388c]"
                    />
                    <select
                      value={testForm.turnaround_unit}
                      onChange={(e) => setTestForm({ ...testForm, turnaround_unit: e.target.value as TurnaroundUnit })}
                      className="w-1/2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#25388c]"
                    >
                      <option value="MINUTES">Minutes</option>
                      <option value="HOURS">Hours</option>
                      <option value="DAYS">Days</option>
                    </select>
                  </div>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Testing Method
                  </label>
                  <input
                    type="text"
                    value={testForm.method}
                    onChange={(e) => setTestForm({ ...testForm, method: e.target.value })}
                    placeholder="e.g. Automated Cell Counter, Spectrophotometry"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#25388c]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Ref Range (Male)
                  </label>
                  <input
                    type="text"
                    value={testForm.reference_range_male}
                    onChange={(e) => setTestForm({ ...testForm, reference_range_male: e.target.value })}
                    placeholder="e.g. 13.5 - 17.5"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#25388c]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                    Ref Range (Female)
                  </label>
                  <input
                    type="text"
                    value={testForm.reference_range_female}
                    onChange={(e) => setTestForm({ ...testForm, reference_range_female: e.target.value })}
                    placeholder="e.g. 12.0 - 15.5"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3.5 py-2.5 text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-[#25388c]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowTestModal(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-50 text-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 text-xs font-bold rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs flex items-center gap-1.5"
                >
                  {saving ? 'Saving...' : <><Check className="h-4 w-4" /> Save to Catalog</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─── MODAL: ADD CATEGORY ────────────────────────────────────────────── */}
      {showCatModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-2xl p-6">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 mb-4">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">Add Lab Category</h3>
              <button onClick={() => setShowCatModal(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Category Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={catForm.name}
                  onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                  placeholder="e.g. Microbiology, Immunology"
                  required
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#25388c]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Category Code <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  value={catForm.code}
                  onChange={(e) => setCatForm({ ...catForm, code: e.target.value.toUpperCase() })}
                  placeholder="e.g. MIC, IMM"
                  required
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3.5 py-2.5 text-sm font-mono outline-none focus:ring-2 focus:ring-[#25388c]"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                  Description
                </label>
                <input
                  type="text"
                  value={catForm.description}
                  onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                  placeholder="Brief description of department investigations"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#111C44] px-3.5 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[#25388c]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowCatModal(false)}
                  className="px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-bold rounded-xl bg-[#25388c] text-white"
                >
                  {saving ? 'Creating...' : 'Create Category'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
