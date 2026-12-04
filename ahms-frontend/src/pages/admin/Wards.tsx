import { useEffect, useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { api, errorMessage } from '../../lib/api'
import { Can } from '../../lib/can'
import { EmptyState, Spinner } from '../../components/ui'
import {
  Hospital,
  Bed as BedIcon,
  CheckCircle2,
  AlertTriangle,
  Wrench,
  Stethoscope,
  Search,
  RotateCcw,
  LayoutGrid,
  Table as TableIcon,
  Plus,
  Edit3,
  X,
  ExternalLink,
  MapPin,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight
} from 'lucide-react'

interface Ward {
  id: string
  code: string
  name: string
  location: string
  department_id?: string
  department_name?: string
  is_active: boolean
  total_beds: number
  available_beds: number
  occupied_beds: number
  reserved_beds: number
  maintenance_beds: number
  beds?: Bed[]
}

interface Bed {
  id: string
  ward_id: string
  ward_name?: string
  bed_no: string
  bed_type: string
  status: string
  is_active: boolean
}

interface Department {
  id: string
  name: string
  code?: string
}

interface AdmissionSummary {
  id: string
  admission_no: string
  patient_id: string
  uhid: string
  patient_name: string
  doctor_id: string
  doctor_name: string
  department_id: string
  department_name: string
  bed_id?: string
  bed_no?: string
  ward_name?: string
  admission_date: string
  status: string
}

// Flat room/bed item for the Cliniva "Rooms by Department" table
interface RoomItem {
  bedId: string
  bedNo: string
  bedType: string
  status: string // Effective status: AVAILABLE, OCCUPIED, MAINTENANCE, RESERVED
  wardId: string
  wardCode: string
  wardName: string
  location: string
  floor: string
  departmentId: string
  departmentName: string
  isActive: boolean
  // Active admission info (if occupied)
  admissionId?: string
  admissionNo?: string
  patientId?: string
  patientName?: string
  patientUHID?: string
  doctorId?: string
  doctorName?: string
  admissionDate?: string
}

const BED_TYPES = ['GENERAL', 'SEMI_PRIVATE', 'PRIVATE', 'ICU']

export default function Wards() {
  const [wards, setWards] = useState<Ward[] | null>(null)
  const [departments, setDepartments] = useState<Department[]>([])
  const [activeAdmissions, setActiveAdmissions] = useState<AdmissionSummary[]>([])
  const [error, setError] = useState('')
  const [successMsg, setSuccessMsg] = useState('')
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(false)

  // View Toggle: 'table' (Rooms by Department) vs 'cards' (Ward Cards View)
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table')

  // Search & Filters state
  const [searchQuery, setSearchQuery] = useState('')
  const [departmentFilter, setDepartmentFilter] = useState('ALL')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [typeFilter, setTypeFilter] = useState('ALL')
  const [page, setPage] = useState(1)
  const PAGE_SIZE = 10

  useEffect(() => {
    setPage(1)
  }, [searchQuery, departmentFilter, statusFilter, typeFilter])

  // Modals state
  const [showWardModal, setShowWardModal] = useState(false)
  const [showBedModal, setShowBedModal] = useState(false)
  const [editWard, setEditWard] = useState<Ward | null>(null)
  const [editBed, setEditBed] = useState<Bed | null>(null)
  const [statusChangeBed, setStatusChangeBed] = useState<RoomItem | null>(null)
  const [newStatus, setNewStatus] = useState('AVAILABLE')

  // Forms state
  const [wardForm, setWardForm] = useState({
    code: '',
    name: '',
    location: '',
    department_id: '',
    is_active: true,
  })
  const [bedForm, setBedForm] = useState({
    ward_id: '',
    bed_no: '',
    bed_type: 'GENERAL',
    status: 'AVAILABLE',
    is_active: true,
  })

  // Load live data from backend
  const loadData = async () => {
    setLoading(true)
    setError('')
    try {
      const [wardsRes, deptsRes, admRes] = await Promise.allSettled([
        api.get<{ data: Ward[] }>('/wards'),
        api.get<{ data: Department[] }>('/departments'),
        api.get<{ data: AdmissionSummary[] }>('/admissions', { params: { status: 'ADMITTED' } }),
      ])

      if (wardsRes.status === 'fulfilled') {
        setWards(wardsRes.value.data.data || [])
      } else {
        setError(errorMessage(wardsRes.reason, 'Failed to load wards'))
      }

      if (deptsRes.status === 'fulfilled') {
        setDepartments(deptsRes.value.data.data || [])
      }

      if (admRes.status === 'fulfilled') {
        setActiveAdmissions(admRes.value.data.data || [])
      }
    } catch (err) {
      setError(errorMessage(err, 'Failed to fetch data'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  // Auto-clear success message after 4s
  useEffect(() => {
    if (successMsg) {
      const t = setTimeout(() => setSuccessMsg(''), 4000)
      return () => clearTimeout(t)
    }
  }, [successMsg])

  // Map active admissions by bed_id for 100% strict sync
  const activeAdmissionsByBedId = useMemo(() => {
    const map = new Map<string, AdmissionSummary>()
    activeAdmissions.forEach((a) => {
      if (a.bed_id && a.status === 'ADMITTED') {
        map.set(a.bed_id, a)
      }
    })
    return map
  }, [activeAdmissions])

  // Build flattened RoomItems list with synchronized admission & department data
  const allRooms = useMemo<RoomItem[]>(() => {
    if (!wards) return []
    const rooms: RoomItem[] = []

    wards.forEach((w) => {
      const deptName = w.department_name || (departments.find((d) => d.id === w.department_id)?.name ?? 'General IPD')
      const wardLocation = w.location || 'Main Hospital'

      // Extract floor info cleanly from location string if present
      let floor = '—'
      if (wardLocation.toLowerCase().includes('floor 1') || wardLocation.toLowerCase().includes('1st')) floor = 'Floor 1'
      else if (wardLocation.toLowerCase().includes('floor 2') || wardLocation.toLowerCase().includes('2nd')) floor = 'Floor 2'
      else if (wardLocation.toLowerCase().includes('floor 3') || wardLocation.toLowerCase().includes('3rd')) floor = 'Floor 3'
      else if (wardLocation.toLowerCase().includes('floor 4') || wardLocation.toLowerCase().includes('4th')) floor = 'Floor 4'
      else if (wardLocation.toLowerCase().includes('ground')) floor = 'Ground Floor'
      else floor = wardLocation

      ;(w.beds || []).forEach((b) => {
        const activeAdm = activeAdmissionsByBedId.get(b.id)
        // Strict synchronization: if bed has an active admission, it is definitively OCCUPIED
        const effectiveStatus = activeAdm ? 'OCCUPIED' : b.status

        rooms.push({
          bedId: b.id,
          bedNo: b.bed_no,
          bedType: b.bed_type || 'GENERAL',
          status: effectiveStatus,
          wardId: w.id,
          wardCode: w.code,
          wardName: w.name,
          location: wardLocation,
          floor,
          departmentId: w.department_id || '',
          departmentName: deptName,
          isActive: b.is_active,
          admissionId: activeAdm?.id,
          admissionNo: activeAdm?.admission_no,
          patientId: activeAdm?.patient_id,
          patientName: activeAdm?.patient_name,
          patientUHID: activeAdm?.uhid,
          doctorId: activeAdm?.doctor_id,
          doctorName: activeAdm?.doctor_name,
          admissionDate: activeAdm?.admission_date,
        })
      })
    })

    return rooms
  }, [wards, departments, activeAdmissionsByBedId])

  // Summary Metrics calculated strictly from the validated real dataset
  const metrics = useMemo(() => {
    const total = allRooms.length
    const available = allRooms.filter((r) => r.status === 'AVAILABLE').length
    const occupied = allRooms.filter((r) => r.status === 'OCCUPIED').length
    const maintenance = allRooms.filter((r) => r.status === 'MAINTENANCE').length
    const reserved = allRooms.filter((r) => r.status === 'RESERVED').length
    return { total, available, occupied, maintenance, reserved }
  }, [allRooms])

  // Filtered rooms for the table/cards
  const filteredRooms = useMemo(() => {
    return allRooms.filter((r) => {
      // Department Filter
      if (departmentFilter !== 'ALL') {
        const matchesDeptId = r.departmentId === departmentFilter
        const matchesDeptName = r.departmentName.toLowerCase() === departmentFilter.toLowerCase()
        if (!matchesDeptId && !matchesDeptName) return false
      }

      // Status Filter
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false

      // Type Filter
      if (typeFilter !== 'ALL' && r.bedType !== typeFilter) return false

      // Search Query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase()
        const matchBedNo = r.bedNo.toLowerCase().includes(q)
        const matchDept = r.departmentName.toLowerCase().includes(q)
        const matchWard = r.wardName.toLowerCase().includes(q) || r.wardCode.toLowerCase().includes(q)
        const matchPatient = r.patientName?.toLowerCase().includes(q) || r.patientUHID?.toLowerCase().includes(q)
        const matchDoctor = r.doctorName?.toLowerCase().includes(q)
        const matchAdmNo = r.admissionNo?.toLowerCase().includes(q)
        if (!matchBedNo && !matchDept && !matchWard && !matchPatient && !matchDoctor && !matchAdmNo) {
          return false
        }
      }

      return true
    })
  }, [allRooms, departmentFilter, statusFilter, typeFilter, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filteredRooms.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const paginatedRooms = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE
    return filteredRooms.slice(start, start + PAGE_SIZE)
  }, [filteredRooms, currentPage])

  // Clear filters
  const resetFilters = () => {
    setSearchQuery('')
    setDepartmentFilter('ALL')
    setStatusFilter('ALL')
    setTypeFilter('ALL')
  }

  // Save Ward (Create or Edit)
  const saveWard = async (e: React.FormEvent) => {
    e.preventDefault()
    setActionLoading(true)
    setError('')
    try {
      const payload = {
        ...wardForm,
        department_id: wardForm.department_id || undefined,
      }
      if (editWard) {
        await api.put(`/wards/${editWard.id}`, payload)
        setSuccessMsg(`Ward ${wardForm.code} updated successfully.`)
      } else {
        await api.post('/wards', payload)
        setSuccessMsg(`New ward ${wardForm.code} created successfully.`)
      }
      setShowWardModal(false)
      setEditWard(null)
      setWardForm({ code: '', name: '', location: '', department_id: '', is_active: true })
      loadData()
    } catch (err) {
      setError(errorMessage(err, 'Failed to save ward'))
    } finally {
      setActionLoading(false)
    }
  }

  // Save Bed (Create or Edit)
  const saveBed = async (e: React.FormEvent) => {
    e.preventDefault()
    setActionLoading(true)
    setError('')
    try {
      const payload = {
        ...bedForm,
        is_active: bedForm.is_active,
      }
      if (editBed) {
        await api.put(`/beds/${editBed.id}`, payload)
        setSuccessMsg(`Bed ${bedForm.bed_no} updated successfully.`)
      } else {
        await api.post('/beds', payload)
        setSuccessMsg(`New bed ${bedForm.bed_no} added successfully.`)
      }
      setShowBedModal(false)
      setEditBed(null)
      setBedForm({ ward_id: '', bed_no: '', bed_type: 'GENERAL', status: 'AVAILABLE', is_active: true })
      loadData()
    } catch (err) {
      setError(errorMessage(err, 'Failed to save bed'))
    } finally {
      setActionLoading(false)
    }
  }

  // Handle Safe Status Change
  const handleConfirmStatusChange = async () => {
    if (!statusChangeBed) return

    // Pre-validation rule: An occupied bed cannot be marked available without discharge/transfer
    if (statusChangeBed.status === 'OCCUPIED' && newStatus !== 'OCCUPIED') {
      alert(
        `Cannot change status: Bed ${statusChangeBed.bedNo} is currently occupied by patient ${
          statusChangeBed.patientName || 'Admitted Patient'
        } (Admission #${statusChangeBed.admissionNo || '—'}).\n\nPlease discharge or transfer the patient from IPD Admissions first.`
      )
      return
    }

    setActionLoading(true)
    setError('')
    try {
      await api.put(`/beds/${statusChangeBed.bedId}/status`, { status: newStatus })
      setSuccessMsg(`Bed ${statusChangeBed.bedNo} status changed to ${newStatus}.`)
      setStatusChangeBed(null)
      loadData()
    } catch (err) {
      setError(errorMessage(err, 'Failed to update bed status'))
    } finally {
      setActionLoading(false)
    }
  }

  const openAddWard = () => {
    setEditWard(null)
    setWardForm({ code: '', name: '', location: '', department_id: '', is_active: true })
    setShowWardModal(true)
  }

  const openEditWardModal = (w: Ward) => {
    setEditWard(w)
    setWardForm({
      code: w.code,
      name: w.name,
      location: w.location || '',
      department_id: w.department_id || '',
      is_active: w.is_active,
    })
    setShowWardModal(true)
  }

  const openAddBed = () => {
    setEditBed(null)
    setBedForm({
      ward_id: wards?.[0]?.id || '',
      bed_no: '',
      bed_type: 'GENERAL',
      status: 'AVAILABLE',
      is_active: true,
    })
    setShowBedModal(true)
  }

  const openEditBedModal = (room: RoomItem) => {
    const rawWard = wards?.find((w) => w.id === room.wardId)
    const rawBed = rawWard?.beds?.find((b) => b.id === room.bedId)
    if (rawBed) {
      setEditBed(rawBed)
      setBedForm({
        ward_id: rawBed.ward_id,
        bed_no: rawBed.bed_no,
        bed_type: rawBed.bed_type,
        status: rawBed.status,
        is_active: rawBed.is_active,
      })
      setShowBedModal(true)
    }
  }

  const statusBadge = (s: string) => {
    switch (s) {
      case 'AVAILABLE':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20 dark:bg-emerald-950/40 dark:text-emerald-300 px-3 py-1 text-xs font-semibold uppercase tracking-wider">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500"></span>
            Available
          </span>
        )
      case 'OCCUPIED':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 text-blue-700 ring-1 ring-blue-600/20 dark:bg-blue-950/40 dark:text-blue-300 px-3 py-1 text-xs font-semibold uppercase tracking-wider">
            <span className="h-1.5 w-1.5 rounded-full bg-blue-500"></span>
            Occupied
          </span>
        )
      case 'MAINTENANCE':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 text-rose-700 ring-1 ring-rose-600/20 dark:bg-rose-950/40 dark:text-rose-300 px-3 py-1 text-xs font-semibold uppercase tracking-wider">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-500"></span>
            Maintenance
          </span>
        )
      case 'RESERVED':
        return (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 text-amber-700 ring-1 ring-amber-600/20 dark:bg-amber-950/40 dark:text-amber-300 px-3 py-1 text-xs font-semibold uppercase tracking-wider">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500"></span>
            Reserved
          </span>
        )
      default:
        return (
          <span className="inline-flex items-center rounded-full bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 px-2.5 py-1 text-xs font-semibold uppercase">
            {s}
          </span>
        )
    }
  }

  const roomTypeBadge = (type: string) => {
    switch (type) {
      case 'ICU':
        return <span className="font-semibold text-rose-600 dark:text-rose-400">ICU Bed</span>
      case 'PRIVATE':
        return <span className="font-semibold text-purple-600 dark:text-purple-400">Private</span>
      case 'SEMI_PRIVATE':
        return <span className="font-semibold text-indigo-600 dark:text-indigo-400">Semi-Private</span>
      default:
        return <span className="text-slate-700 dark:text-slate-300">General</span>
    }
  }

  return (
    <div className="space-y-5">
      {/* 1. Header Bar with Breadcrumb and Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between border-b border-slate-200/80 dark:border-slate-800 pb-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-800 dark:text-slate-100">
            Rooms by Department
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage wards, bed availability, and active patient occupancy by department
          </p>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          {/* View Toggle */}
          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-1 shadow-xs">
            <button
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Table View (Rooms by Department)"
            >
              <TableIcon className="h-3.5 w-3.5" />
              <span>Table</span>
            </button>
            <button
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                viewMode === 'cards'
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
              title="Ward Cards View"
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              <span>Ward Cards</span>
            </button>
          </div>

          <button
            onClick={loadData}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-xs transition-all cursor-pointer"
            title="Refresh Data"
          >
            <RotateCcw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <Can permission="ward.manage">
            <button
              onClick={openAddBed}
              className="inline-flex items-center gap-1.5 rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 hover:bg-teal-100/80 px-4 py-2 text-xs font-semibold shadow-xs transition-all cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Bed
            </button>
          </Can>

          <Can permission="ward.manage">
            <button
              onClick={openAddWard}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white px-4 py-2 text-xs font-semibold shadow-xs hover:shadow transition-all cursor-pointer"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Ward
            </button>
          </Can>
        </div>
      </div>

      {/* 2. Messages */}
      {error && (
        <div className="flex items-center justify-between rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError('')} className="text-rose-500 hover:text-rose-700">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center justify-between rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
          <button onClick={() => setSuccessMsg('')} className="text-emerald-500 hover:text-emerald-700">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* 3. Executive KPI Summary Cards (Actual Verified Calculations) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Total Beds */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">Total Beds</span>
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
              <Hospital className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-800 dark:text-slate-100">{metrics.total}</p>
          <p className="mt-0.5 text-xs text-slate-400">{wards?.length || 0} active hospital wards</p>
        </div>

        {/* Available Beds */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-emerald-600 dark:text-emerald-400">Available Beds</span>
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-semibold text-emerald-600 dark:text-emerald-400">{metrics.available}</p>
          <p className="mt-0.5 text-xs text-slate-400">Ready for patient admission</p>
        </div>

        {/* Occupied Beds */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-blue-600 dark:text-blue-400">Occupied Beds</span>
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
              <BedIcon className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-800 dark:text-slate-100">{metrics.occupied}</p>
          <p className="mt-0.5 text-xs text-slate-400">Currently admitted in IPD</p>
        </div>

        {/* Under Maintenance / Reserved */}
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium uppercase tracking-wider text-rose-600 dark:text-rose-400">Maintenance & Hold</span>
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400">
              <Wrench className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-2xl font-semibold text-rose-600 dark:text-rose-400">
            {metrics.maintenance + metrics.reserved}
          </p>
          <p className="mt-0.5 text-xs text-slate-400">
            {metrics.maintenance} maintenance · {metrics.reserved} reserved
          </p>
        </div>
      </div>

      {/* 4. Filter Toolbar (Cliniva Styled) */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative flex-1 min-w-0 sm:min-w-[240px]">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by bed number, department, patient name, doctor..."
              className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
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

          {/* Dropdown Filters */}
          <div className="flex flex-wrap items-center gap-2.5 min-w-0 max-w-full">
            {/* Department Filter */}
            <div className="relative w-full sm:w-auto max-w-full">
              <select
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                className="w-full max-w-full appearance-none text-xs sm:text-sm font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 pl-3.5 pr-8 py-2 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/20 cursor-pointer"
              >
                <option value="ALL">All Departments</option>
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name.toUpperCase()}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
            </div>

            {/* Status Filter */}
            <div className="relative w-full xs:w-auto sm:w-auto max-w-full">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-full max-w-full appearance-none text-xs sm:text-sm font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 pl-3.5 pr-8 py-2 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/20 cursor-pointer"
              >
                <option value="ALL">All Statuses</option>
                <option value="AVAILABLE">Available</option>
                <option value="OCCUPIED">Occupied</option>
                <option value="MAINTENANCE">Maintenance</option>
                <option value="RESERVED">Reserved</option>
              </select>
              <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
            </div>

            {/* Bed Type Filter */}
            <div className="relative w-full xs:w-auto sm:w-auto max-w-full">
              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value)}
                className="w-full max-w-full appearance-none text-xs sm:text-sm font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/50 dark:bg-slate-800/40 pl-3.5 pr-8 py-2 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/20 cursor-pointer"
              >
                <option value="ALL">All Bed Types</option>
                {BED_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t.replace(/_/g, ' ')}
                  </option>
                ))}
              </select>
              <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400 pointer-events-none" />
            </div>

            {/* Clear Filters Button */}
            {(departmentFilter !== 'ALL' || statusFilter !== 'ALL' || typeFilter !== 'ALL' || searchQuery) && (
              <button
                onClick={resetFilters}
                className="inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                title="Reset all filters"
              >
                <X className="h-3.5 w-3.5" />
                Clear
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 5. VIEW A: Rooms by Department (Main Table View) */}
      {viewMode === 'table' && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs overflow-hidden">
          {loading ? (
            <div className="p-12">
              <Spinner label="Loading hospital rooms and bed occupancy..." />
            </div>
          ) : filteredRooms.length === 0 ? (
            <div className="p-8">
              <EmptyState message="No rooms or beds matching the selected filters" />
            </div>
          ) : (
            <>
              {/* Mobile Swipe Hint */}
              <div className="flex items-center justify-between px-4 py-2 bg-slate-50/90 dark:bg-slate-900/80 border-b border-slate-200/80 dark:border-slate-800 text-[11px] font-medium text-slate-500 sm:hidden">
                <span>← स्वाइप करके पूरा टेबल देखें (Swipe) →</span>
                <span className="font-semibold text-slate-700 dark:text-slate-300">{filteredRooms.length} Beds</span>
              </div>

              <div className="overflow-x-auto touch-pan-x">
                <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50 text-[11px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    <th className="px-3 py-3 whitespace-nowrap">Room / Bed</th>
                    <th className="px-3 py-3">Department</th>
                    <th className="px-3 py-3 whitespace-nowrap">Room Type</th>
                    <th className="px-3 py-3">Floor / Ward</th>
                    <th className="px-3 py-3 whitespace-nowrap">Status</th>
                    <th className="px-3 py-3">Doctor</th>
                    <th className="px-3 py-3">Patient</th>
                    <th className="px-3 py-3 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70 text-sm">
                  {paginatedRooms.map((room) => (
                    <tr
                      key={room.bedId}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      {/* Room / Bed Number */}
                      <td className="px-3 py-3 font-bold font-mono text-slate-900 dark:text-white whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <div
                            className={`grid h-7 w-7 shrink-0 place-items-center rounded-lg ${
                              room.status === 'AVAILABLE'
                                ? 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400'
                                : room.status === 'OCCUPIED'
                                ? 'bg-blue-50 text-blue-600 dark:bg-blue-950/40 dark:text-blue-400'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            <BedIcon className="h-3.5 w-3.5" />
                          </div>
                          <span>{room.bedNo}</span>
                        </div>
                      </td>

                      {/* Department */}
                      <td className="px-3 py-3 font-semibold text-slate-800 dark:text-slate-200 text-xs">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-2 w-2 shrink-0 rounded-full bg-teal-600 dark:bg-teal-400"></span>
                          {room.departmentName?.toUpperCase()}
                        </span>
                      </td>

                      {/* Room Type */}
                      <td className="px-3 py-3 text-xs whitespace-nowrap">{roomTypeBadge(room.bedType)}</td>

                      {/* Floor / Ward */}
                      <td className="px-3 py-3">
                        <div className="text-xs">
                          <p className="font-semibold text-slate-700 dark:text-slate-300">{room.floor}</p>
                          <p className="text-[11px] text-slate-400 font-mono mt-0.5">{room.wardName}</p>
                        </div>
                      </td>

                      {/* Room Status Badge */}
                      <td className="px-3 py-3 whitespace-nowrap">{statusBadge(room.status)}</td>

                      {/* Assigned Doctor */}
                      <td className="px-3 py-3">
                        {room.doctorName ? (
                          <Link
                            to={room.doctorId ? `/admin/doctors/${room.doctorId}` : '/admin/doctors'}
                            className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:text-teal-600 dark:hover:text-teal-400 hover:underline cursor-pointer"
                            title="View Doctor Profile"
                          >
                            <Stethoscope className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                            <span>Dr. {room.doctorName}</span>
                          </Link>
                        ) : (
                          <span className="text-slate-400 text-xs font-medium">—</span>
                        )}
                      </td>

                      {/* Patient Details */}
                      <td className="px-3 py-3">
                        {room.patientName ? (
                          <Link
                            to={`/admin/patients/${room.patientId}`}
                            className="group flex flex-col text-xs hover:underline cursor-pointer"
                          >
                            <span className="font-bold text-slate-900 dark:text-white group-hover:text-teal-600 dark:group-hover:text-teal-400">
                              {room.patientName}
                            </span>
                            <span className="font-mono text-[11px] text-teal-700 dark:text-teal-400">
                              {room.patientUHID} · Adm #{room.admissionNo}
                            </span>
                          </Link>
                        ) : (
                          <span className="text-slate-400 text-xs font-medium">—</span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {/* If occupied, quick link to admission */}
                          {room.admissionId && (
                            <Link
                              to={`/admin/admissions/${room.admissionId}`}
                              className="w-8 h-8 rounded-lg bg-blue-100/90 hover:bg-blue-200 text-blue-600 dark:bg-blue-950/60 dark:hover:bg-blue-900/60 dark:text-blue-400 flex items-center justify-center transition-colors cursor-pointer border border-blue-200/70 dark:border-blue-800/50 shadow-xs active:scale-95"
                              title="View IPD Admission Chart"
                            >
                              <ExternalLink className="h-4 w-4" />
                            </Link>
                          )}

                          <Can permission="ward.manage">
                            <button
                              onClick={() => {
                                setStatusChangeBed(room)
                                setNewStatus(room.status)
                              }}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors shadow-xs"
                              title="Update Bed Status"
                            >
                              Status
                            </button>
                          </Can>

                          <Can permission="ward.manage">
                            <button
                              onClick={() => openEditBedModal(room)}
                              className="w-8 h-8 rounded-lg bg-emerald-100/90 hover:bg-emerald-200 text-emerald-600 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/60 dark:text-emerald-400 flex items-center justify-center transition-colors cursor-pointer border border-emerald-200/70 dark:border-emerald-800/50 shadow-xs active:scale-95"
                              title="Edit Bed"
                            >
                              <Edit3 className="h-4 w-4" />
                            </button>
                          </Can>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

              {/* Pagination Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800 px-4 py-3 text-xs text-slate-600 dark:text-slate-400">
                <span>
                  Showing{' '}
                  <strong className="text-slate-800 dark:text-slate-200">
                    {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, filteredRooms.length)}
                  </strong>{' '}
                  of <strong className="text-slate-800 dark:text-slate-200">{filteredRooms.length}</strong> beds
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" /> Prev
                  </button>
                  <span className="px-2 font-semibold text-slate-700 dark:text-slate-200">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-2.5 font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    Next <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* 6. VIEW B: Ward Cards View (Visual Ward-wise layout) */}
      {viewMode === 'cards' && (
        <div className="space-y-6">
          {loading ? (
            <Spinner label="Loading wards..." />
          ) : !wards || wards.length === 0 ? (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-8">
              <EmptyState message="No wards found" />
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {wards.map((w) => {
                const deptName =
                  (w.department_name || (departments.find((d) => d.id === w.department_id)?.name ?? 'General IPD')).toUpperCase()
                const wardBeds = allRooms.filter((r) => r.wardId === w.id)
                const wardTotal = wardBeds.length
                const wardAvail = wardBeds.filter((r) => r.status === 'AVAILABLE').length
                const wardOccupied = wardBeds.filter((r) => r.status === 'OCCUPIED').length
                const occupancyPct = wardTotal > 0 ? Math.round((wardOccupied / wardTotal) * 100) : 0

                return (
                  <div
                    key={w.id}
                    className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 shadow-xs hover:shadow-md transition-shadow"
                  >
                    <div className="flex items-start justify-between pb-4 border-b border-slate-100 dark:border-slate-800">
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                            {w.code} — {w.name}
                          </h3>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                          <Building2 className="h-3 w-3 text-teal-600" />
                          <span>{deptName}</span>
                          <span>·</span>
                          <MapPin className="h-3 w-3 text-amber-600" />
                          <span>{w.location || 'Main Block'}</span>
                        </p>
                      </div>

                      <Can permission="ward.manage">
                        <button
                          onClick={() => openEditWardModal(w)}
                          className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Edit Ward
                        </button>
                      </Can>
                    </div>

                    {/* Ward Stats & Progress Bar */}
                    <div className="mt-4">
                      <div className="flex items-center justify-between text-xs font-semibold mb-1.5">
                        <span className="text-slate-600 dark:text-slate-400">
                          Occupancy: {wardOccupied} of {wardTotal} beds
                        </span>
                        <span className="font-mono text-teal-700 dark:text-teal-400">{occupancyPct}%</span>
                      </div>
                      <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full transition-all duration-500 ${
                            occupancyPct > 85 ? 'bg-rose-500' : occupancyPct > 50 ? 'bg-amber-500' : 'bg-teal-600'
                          }`}
                          style={{ width: `${occupancyPct}%` }}
                        ></div>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2 text-xs">
                        <span className="rounded-md bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 font-semibold">
                          {wardAvail} Available
                        </span>
                        <span className="rounded-md bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 px-2 py-0.5 font-semibold">
                          {wardOccupied} Occupied
                        </span>
                      </div>
                    </div>

                    {/* Visual Bed Grid */}
                    <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400 mb-2.5">
                        Bed Matrix ({wardBeds.length})
                      </p>
                      {wardBeds.length === 0 ? (
                        <p className="text-xs text-slate-400 italic">No beds in this ward yet</p>
                      ) : (
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                          {wardBeds.map((b) => (
                            <div
                              key={b.bedId}
                              onClick={() => {
                                setStatusChangeBed(b)
                                setNewStatus(b.status)
                              }}
                              className={`p-2 rounded-xl border text-center transition-all cursor-pointer ${
                                b.status === 'AVAILABLE'
                                  ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/20 text-emerald-800 dark:text-emerald-300 hover:border-emerald-400'
                                  : b.status === 'OCCUPIED'
                                  ? 'border-blue-200 dark:border-blue-800/60 bg-blue-50/50 dark:bg-blue-950/20 text-blue-800 dark:text-blue-300 hover:border-blue-400'
                                  : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 text-slate-600 dark:text-slate-400'
                              }`}
                              title={
                                b.status === 'OCCUPIED'
                                  ? `${b.bedNo} (${b.bedType}): Occupied by ${b.patientName || 'Admitted Patient'}`
                                  : `${b.bedNo} (${b.bedType}): ${b.status}`
                              }
                            >
                              <span className="block font-mono text-xs font-bold">{b.bedNo}</span>
                              <span className="block text-[10px] uppercase opacity-75">{b.bedType.slice(0, 3)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* 7. MODAL: Create / Edit Ward */}
      {showWardModal && (
        <div role="dialog" aria-modal="true" aria-label="Ward details" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-5">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white" style={{ fontFamily: "'Poppins', sans-serif" }}>
                {editWard ? `Edit Ward: ${editWard.code}` : 'Add New Hospital Ward'}
              </h3>
              <button
                onClick={() => setShowWardModal(false)}
                className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={saveWard} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Ward Code *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. KAYAIPD, PANCH1"
                  value={wardForm.code}
                  onChange={(e) => setWardForm({ ...wardForm, code: e.target.value.toUpperCase() })}
                  className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Ward Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Kayachikitsa General Ward"
                  value={wardForm.name}
                  onChange={(e) => setWardForm({ ...wardForm, name: e.target.value })}
                  className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Floor / Location
                </label>
                <input
                  type="text"
                  placeholder="e.g. Block A · Floor 1, Room 101-110"
                  value={wardForm.location}
                  onChange={(e) => setWardForm({ ...wardForm, location: e.target.value })}
                  className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Associated Clinical Department
                </label>
                <select
                  value={wardForm.department_id}
                  onChange={(e) => setWardForm({ ...wardForm, department_id: e.target.value })}
                  className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                >
                  <option value="">None / General Hospital</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name.toUpperCase()} {d.code ? `(${d.code})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <input
                  type="checkbox"
                  id="ward_active"
                  checked={wardForm.is_active}
                  onChange={(e) => setWardForm({ ...wardForm, is_active: e.target.checked })}
                  className="h-4 w-4 rounded text-teal-600 focus:ring-teal-500"
                />
                <label htmlFor="ward_active" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Ward is Active & Open for Admissions
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowWardModal(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white px-5 py-2 text-xs font-semibold shadow-xs cursor-pointer"
                >
                  {actionLoading ? 'Saving...' : editWard ? 'Update Ward' : 'Create Ward'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 8. MODAL: Create / Edit Bed */}
      {showBedModal && (
        <div role="dialog" aria-modal="true" aria-label={editBed ? `Edit Bed: ${editBed.bed_no}` : 'Add New Hospital Bed'} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-5">
              <h3 className="text-lg font-bold text-slate-900 dark:text-white" style={{ fontFamily: "'Poppins', sans-serif" }}>
                {editBed ? `Edit Bed: ${editBed.bed_no}` : 'Add New Hospital Bed'}
              </h3>
              <button
                onClick={() => setShowBedModal(false)}
                className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={saveBed} className="space-y-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Select Ward *
                </label>
                <select
                  required
                  value={bedForm.ward_id}
                  onChange={(e) => setBedForm({ ...bedForm, ward_id: e.target.value })}
                  className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                >
                  <option value="">Select ward</option>
                  {(wards || []).map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.code} — {w.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Bed / Room Number *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. 101, G1, P4"
                  value={bedForm.bed_no}
                  onChange={(e) => setBedForm({ ...bedForm, bed_no: e.target.value })}
                  className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                  Bed Category / Room Type
                </label>
                <select
                  value={bedForm.bed_type}
                  onChange={(e) => setBedForm({ ...bedForm, bed_type: e.target.value })}
                  className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                >
                  {BED_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t.replace(/_/g, ' ')}
                    </option>
                  ))}
                </select>
              </div>

              {!editBed && (
                <div>
                  <label className="text-xs font-semibold text-slate-700 dark:text-slate-300 block mb-1.5">
                    Initial Status
                  </label>
                  <select
                    value={bedForm.status}
                    onChange={(e) => setBedForm({ ...bedForm, status: e.target.value })}
                    className="w-full text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  >
                    <option value="AVAILABLE">Available</option>
                    <option value="MAINTENANCE">Maintenance</option>
                    <option value="RESERVED">Reserved</option>
                  </select>
                </div>
              )}

              <div className="flex items-center gap-3 pt-2">
                <input
                  type="checkbox"
                  id="bed_active"
                  checked={bedForm.is_active}
                  onChange={(e) => setBedForm({ ...bedForm, is_active: e.target.checked })}
                  className="h-4 w-4 rounded text-teal-600 focus:ring-teal-500"
                />
                <label htmlFor="bed_active" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Bed is Active in Hospital Inventory
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowBedModal(false)}
                  className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={actionLoading}
                  className="rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white px-5 py-2 text-xs font-semibold shadow-xs cursor-pointer"
                >
                  {actionLoading ? 'Saving...' : editBed ? 'Update Bed' : 'Create Bed'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 9. MODAL: Safe Bed Status Change Dialog */}
      {statusChangeBed && (
        <div role="dialog" aria-modal="true" aria-label={`Update Status for Bed ${statusChangeBed.bedNo}`} className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 dark:border-slate-800 mb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                  Update Status for Bed {statusChangeBed.bedNo}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {statusChangeBed.departmentName?.toUpperCase()} · {statusChangeBed.wardName}
                </p>
              </div>
              <button
                onClick={() => setStatusChangeBed(null)}
                className="grid h-8 w-8 place-items-center rounded-full text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {statusChangeBed.status === 'OCCUPIED' ? (
              <div className="space-y-4">
                <div className="rounded-xl bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/50 p-4 text-xs text-blue-800 dark:text-blue-300 space-y-2">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <BedIcon className="h-4 w-4" />
                    <span>Bed is Currently Occupied</span>
                  </div>
                  <p>
                    Patient: <strong className="font-semibold">{statusChangeBed.patientName}</strong> (
                    {statusChangeBed.patientUHID})
                  </p>
                  <p>Admission No: {statusChangeBed.admissionNo}</p>
                  <p>Assigned Doctor: Dr. {statusChangeBed.doctorName}</p>
                  <p className="text-slate-500 dark:text-slate-400 text-[11px] pt-1 border-t border-blue-100 dark:border-blue-900">
                    To maintain strict hospital occupancy synchronization, an occupied bed cannot be manually released here. Please transfer or discharge the patient from IPD Admissions.
                  </p>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setStatusChangeBed(null)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50"
                  >
                    Close
                  </button>
                  {statusChangeBed.admissionId && (
                    <Link
                      to={`/admin/admissions/${statusChangeBed.admissionId}`}
                      className="rounded-xl bg-teal-700 hover:bg-teal-800 text-white px-4 py-2 text-xs font-semibold shadow-xs"
                    >
                      Go to Admission
                    </Link>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Choose a new inventory operational status for Bed <strong>{statusChangeBed.bedNo}</strong>:
                </p>

                <div className="space-y-2">
                  {['AVAILABLE', 'MAINTENANCE', 'RESERVED'].map((st) => (
                    <label
                      key={st}
                      className={`flex items-center justify-between p-3 rounded-xl border cursor-pointer transition-all ${
                        newStatus === st
                          ? 'border-teal-600 bg-teal-50/50 dark:bg-teal-950/40 text-teal-900 dark:text-teal-200 ring-2 ring-teal-500/20'
                          : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/40 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="radio"
                          name="bedStatus"
                          value={st}
                          checked={newStatus === st}
                          onChange={(e) => setNewStatus(e.target.value)}
                          className="text-teal-600 focus:ring-teal-500"
                        />
                        <span className="text-xs font-bold uppercase">{st}</span>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {st === 'AVAILABLE'
                          ? 'Ready for admission'
                          : st === 'MAINTENANCE'
                          ? 'Sanitization / repair'
                          : 'Held for scheduled patient'}
                      </span>
                    </label>
                  ))}
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setStatusChangeBed(null)}
                    className="rounded-xl border border-slate-200 dark:border-slate-700 px-4 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={actionLoading}
                    onClick={handleConfirmStatusChange}
                    className="rounded-xl bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white px-5 py-2 text-xs font-semibold shadow-xs cursor-pointer"
                  >
                    {actionLoading ? 'Updating...' : 'Confirm Change'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
