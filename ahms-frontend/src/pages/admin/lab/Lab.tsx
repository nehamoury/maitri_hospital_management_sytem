import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../../lib/auth'
import type { LabOrder, LabTest } from '@/lib/api'
import { LabOrderList } from './components/LabOrderList'
import { LabOrderDetail } from './components/LabOrderDetail'
import { TestMasterList } from './components/TestMasterList'
import { CreateOrderModal } from './components/CreateOrderModal'
import { SampleCollectionModal } from './components/SampleCollectionModal'
import { ResultEntryModal } from './components/ResultEntryModal'
import { DoctorReviewModal } from './components/DoctorReviewModal'
import {
  FlaskConical,
  Home,
  TestTube,
  ClipboardList,
  FileText,
  CalendarPlus,
  BookOpen,
  UserCheck
} from 'lucide-react'

export default function Lab() {
  const { user } = useAuth()
  const [searchParams, setSearchParams] = useSearchParams()

  // Current tab from URL or default to 'catalog' (matching Cliniva reference image)
  const activeTab = searchParams.get('tab') || 'catalog'
  const selectedOrderId = searchParams.get('order_id')

  // Booking modal with optional preselected test
  const [showCreate, setShowCreate] = useState(false)
  const [preselectedTest, setPreselectedTest] = useState<LabTest | null>(null)

  // Workflow modals
  const [activeCollectId, setActiveCollectId] = useState<string | null>(null)
  const [activeResultOrder, setActiveResultOrder] = useState<LabOrder | null>(null)
  const [activeReviewId, setActiveReviewId] = useState<string | null>(null)

  // Permissions check
  const permissions = user?.permissions ?? []
  const canView = permissions.includes('lab.view')
  const canOrder = permissions.includes('lab.order')
  const canCollect = permissions.includes('lab.collect')
  const canResult = permissions.includes('lab.result')
  const canVerify = permissions.includes('lab.verify')
  const canReview = permissions.includes('lab.review')

  // Switch tab helper
  const handleTabChange = (tab: string) => {
    searchParams.delete('order_id')
    searchParams.set('tab', tab)
    setSearchParams(searchParams)
  }

  // Handle select order
  const handleSelectOrder = (id: string) => {
    searchParams.set('order_id', id)
    setSearchParams(searchParams)
  }

  // Back from order details
  const handleBackFromDetail = () => {
    searchParams.delete('order_id')
    setSearchParams(searchParams)
  }

  // Quick book test from catalog
  const handleBookFromCatalog = (test: LabTest) => {
    setPreselectedTest(test)
    setShowCreate(true)
  }

  if (!canView) {
    return (
      <div className="flex h-[60vh] flex-col items-center justify-center gap-2">
        <FlaskConical className="h-10 w-10 text-slate-300" />
        <p className="text-slate-500 text-sm">You do not have permission to view the Laboratory module.</p>
      </div>
    )
  }

  const getTabTitle = () => {
    switch (activeTab) {
      case 'requests':
        return 'Test Requests & Slips'
      case 'collection':
        return 'Sample Collection Worklist'
      case 'assignment':
        return 'Technician & Analyzer Assignment'
      case 'results':
        return 'Investigation Result Entry'
      case 'reports':
        return 'Diagnostic Lab Reports'
      default:
        return 'Test Catalog'
    }
  }

  return (
    <div className="space-y-6 pb-12">
      {/* ─── Breadcrumb & Title Bar (Matching Cliniva Reference) ───────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-slate-800 dark:text-slate-100 tracking-tight">
            {selectedOrderId ? 'Lab Order Details' : getTabTitle()}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Maitri Ayurvedic Hospital central clinical laboratory, investigation requisition slips & diagnostic reports
          </p>
        </div>

        {/* Top Right Breadcrumb Pill */}
        <div className="inline-flex items-center gap-2.5 rounded-xl bg-white dark:bg-[#1E293B] px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 shadow-2xs border border-slate-200/80 dark:border-slate-800 self-start sm:self-auto">
          <Link to="/admin" className="hover:text-[#25388c] dark:hover:text-teal-400 transition-colors">
            <Home className="h-4 w-4 text-slate-500" />
          </Link>
          <span className="text-slate-400">&gt;</span>
          <button onClick={() => handleTabChange('catalog')} className="hover:text-[#25388c] dark:hover:text-teal-400 transition-colors">
            Laboratory
          </button>
          <span className="text-slate-400">&gt;</span>
          <span className="text-[#25388c] dark:text-teal-400 font-bold capitalize">
            {selectedOrderId ? 'Order Details' : getTabTitle()}
          </span>
        </div>
      </div>

      {/* ─── Cliniva Submenu Navigation Pills ─────────────────────────────────── */}
      {!selectedOrderId && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none border-b border-slate-200/80 dark:border-slate-800">
          <button
            onClick={() => handleTabChange('catalog')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'catalog'
                ? 'bg-[#25388c] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <BookOpen className="h-4 w-4" />
            <span>Test Catalog</span>
          </button>

          <button
            onClick={() => handleTabChange('requests')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'requests'
                ? 'bg-[#25388c] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <CalendarPlus className="h-4 w-4" />
            <span>Test Requests</span>
          </button>

          <button
            onClick={() => handleTabChange('collection')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'collection'
                ? 'bg-[#25388c] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <TestTube className="h-4 w-4" />
            <span>Sample Collection</span>
          </button>

          <button
            onClick={() => handleTabChange('assignment')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'assignment'
                ? 'bg-[#25388c] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <UserCheck className="h-4 w-4" />
            <span>Technician Assignment</span>
          </button>

          <button
            onClick={() => handleTabChange('results')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'results'
                ? 'bg-[#25388c] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <ClipboardList className="h-4 w-4" />
            <span>Result Entry</span>
          </button>

          <button
            onClick={() => handleTabChange('reports')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap cursor-pointer ${
              activeTab === 'reports'
                ? 'bg-[#25388c] text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800/60'
            }`}
          >
            <FileText className="h-4 w-4" />
            <span>Lab Reports</span>
          </button>
        </div>
      )}

      {/* ─── Detail View vs Submenu Tabs ───────────────────────────────────────── */}
      {selectedOrderId ? (
        <LabOrderDetail
          orderId={selectedOrderId}
          onBack={handleBackFromDetail}
          onWorkflowAction={() => {}}
          canCollect={canCollect}
          canResult={canResult}
          canVerify={canVerify}
          canReview={canReview}
        />
      ) : activeTab === 'catalog' ? (
        /* Test Catalog matching user's reference image */
        <TestMasterList onBookTest={handleBookFromCatalog} />
      ) : (
        /* All other tabs share the enhanced LabOrderList with active tab filter */
        <LabOrderList
          tabFilter={activeTab as any}
          onSelect={handleSelectOrder}
          onOpenCreate={() => {
            setPreselectedTest(null)
            setShowCreate(true)
          }}
          onOpenCollect={(id) => setActiveCollectId(id)}
          onOpenResult={(order) => setActiveResultOrder(order)}
          onOpenReview={(id) => setActiveReviewId(id)}
          canOrder={canOrder}
          canCollect={canCollect}
          canResult={canResult}
          canReview={canReview}
        />
      )}

      {/* ─── MODAL: CREATE ORDER / TEST BOOKING SLIP ──────────────────────────── */}
      {showCreate && (
        <CreateOrderModal
          initialTest={preselectedTest}
          onClose={() => {
            setShowCreate(false)
            setPreselectedTest(null)
          }}
          onCreated={() => {
            setShowCreate(false)
            setPreselectedTest(null)
            // Switch to requests tab to see newly booked order
            handleTabChange('requests')
          }}
        />
      )}

      {/* ─── MODAL: SAMPLE COLLECTION ────────────────────────────────────────── */}
      {activeCollectId && (
        <SampleCollectionModal
          orderId={activeCollectId}
          onClose={() => setActiveCollectId(null)}
          onDone={() => {
            setActiveCollectId(null)
            handleTabChange('assignment')
          }}
        />
      )}

      {/* ─── MODAL: RESULT ENTRY ─────────────────────────────────────────────── */}
      {activeResultOrder && (
        <ResultEntryModal
          orderId={activeResultOrder.id}
          items={activeResultOrder.items}
          onClose={() => setActiveResultOrder(null)}
          onDone={() => {
            setActiveResultOrder(null)
            handleTabChange('reports')
          }}
        />
      )}

      {/* ─── MODAL: DOCTOR REVIEW ────────────────────────────────────────────── */}
      {activeReviewId && (
        <DoctorReviewModal
          orderId={activeReviewId}
          onClose={() => setActiveReviewId(null)}
          onDone={() => {
            setActiveReviewId(null)
            handleTabChange('reports')
          }}
        />
      )}
    </div>
  )
}
