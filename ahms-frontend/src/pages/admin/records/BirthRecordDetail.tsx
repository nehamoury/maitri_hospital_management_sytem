import { useState, useEffect } from 'react'
import { useParams, Link, useSearchParams } from 'react-router-dom'
import { api } from '../../../lib/api'
import { Baby, Home, ArrowLeft, Printer, AlertCircle } from 'lucide-react'
import { toast } from 'sonner'
import type { BirthRecord } from './BirthRecords'
import { HospitalLogoIcon } from '../../../components/AdminLayout'

export default function BirthRecordDetail() {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const autoPrint = searchParams.get('print') === 'true'

  const [record, setRecord] = useState<BirthRecord | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadDetail() {
      if (!id) return
      setLoading(true)
      try {
        const res = await api.get(`/records/birth/${id}`)
        if (res.data.success) {
          setRecord(res.data.data)
        }
      } catch (err: any) {
        toast.error('Failed to load record details: ' + (err.response?.data?.error || err.message))
      } finally {
        setLoading(false)
      }
    }
    loadDetail()
  }, [id])

  useEffect(() => {
    if (autoPrint && record) {
      setTimeout(() => {
        window.print()
      }, 500)
    }
  }, [autoPrint, record])

  if (loading) {
    return (
      <div className="p-8 text-center text-muted-foreground flex items-center justify-center gap-2">
        <div className="h-5 w-5 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        <span>Loading birth record...</span>
      </div>
    )
  }

  if (!record) {
    return (
      <div className="p-8 text-center space-y-4">
        <AlertCircle className="h-10 w-10 text-rose-500 mx-auto" />
        <h2 className="text-lg font-semibold text-foreground">Birth Record Not Found</h2>
        <Link to="/admin/records/birth" className="text-xs text-primary hover:underline">
          Return to Birth Records List
        </Link>
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-6 max-w-4xl mx-auto space-y-6">
      {/* ── Screen Only: Header & Navigation ── */}
      <div className="print:hidden space-y-3">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
          <Link to="/admin" className="hover:text-primary transition-colors flex items-center gap-1">
            <Home className="h-3.5 w-3.5" />
            <span>Dashboard</span>
          </Link>
          <span>/</span>
          <Link to="/admin/records/birth" className="hover:text-primary transition-colors">
            Birth Records
          </Link>
          <span>/</span>
          <span className="text-foreground font-semibold">Case #{record.case_number}</span>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <Baby className="h-6 w-6 text-primary" />
              <span>Birth Record #{record.case_number}</span>
            </h1>
            <p className="text-xs text-muted-foreground">
              Internal Hospital Birth Intimation and Clinical Registry
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Link
              to="/admin/records/birth"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-input text-xs font-semibold hover:bg-muted transition text-muted-foreground"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to List</span>
            </Link>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition shadow-xs cursor-pointer active:scale-95"
            >
              <Printer className="h-4 w-4" />
              <span>Print Intimation Slip</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Screen Summary Cards ── */}
      <div className="print:hidden grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        {/* Child Card */}
        <div className="bg-card text-card-foreground rounded-2xl border border-border p-4 space-y-2 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground font-medium">Child Details</span>
            {record.gender?.toUpperCase() === 'FEMALE' ? (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-700">
                Female
              </span>
            ) : (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-100 text-teal-700">
                Male
              </span>
            )}
          </div>
          <div className="text-base font-bold text-foreground">
            {record.child_name || 'Baby of ' + record.mother_name}
          </div>
          <div className="text-muted-foreground space-y-1">
            <div>
              DOB: <strong>{new Date(record.birth_date).toLocaleDateString()}</strong> at {record.birth_time}
            </div>
            <div>
              Weight: <strong>{record.birth_weight_kg ? `${record.birth_weight_kg} kg` : '—'}</strong> | Blood:{' '}
              <strong>{record.blood_group || '—'}</strong>
            </div>
            {record.newborn_uhid && (
              <div className="pt-1">
                <Link
                  to={`/admin/patients/${record.newborn_patient_id}`}
                  className="inline-block text-primary hover:underline font-mono font-medium"
                >
                  Newborn Patient: {record.newborn_uhid} &rarr;
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Mother Card */}
        <div className="bg-card text-card-foreground rounded-2xl border border-border p-4 space-y-2 shadow-xs">
          <span className="text-muted-foreground font-medium">Mother & Family</span>
          <div className="text-base font-bold text-foreground">{record.mother_name}</div>
          <div className="text-muted-foreground space-y-1">
            {record.mother_uhid && <div>UHID: <span className="font-mono">{record.mother_uhid}</span></div>}
            {record.father_name && <div>Father: {record.father_name}</div>}
            <div>Mobile: <span className="font-mono">{record.contact_mobile}</span></div>
            {record.address && <div className="truncate">Address: {record.address}</div>}
          </div>
        </div>

        {/* Medical Card */}
        <div className="bg-card text-card-foreground rounded-2xl border border-border p-4 space-y-2 shadow-xs">
          <span className="text-muted-foreground font-medium">Obstetric Details</span>
          <div className="text-base font-bold text-foreground">
            {record.delivery_type === 'CESAREAN' ? 'Cesarean Section' : 'Normal Delivery'}
          </div>
          <div className="text-muted-foreground space-y-1">
            <div>Attending Doctor: <strong>{record.doctor_name || 'Dr. Diksha Singh'}</strong></div>
            <div>Notes: {record.delivery_notes || 'Uneventful recovery'}</div>
            {record.complications && <div className="text-rose-500">Complications: {record.complications}</div>}
          </div>
        </div>
      </div>

      {/* ── Printable Official Birth Intimation Slip (A4 Letterhead) ── */}
      <div className="bg-white text-slate-900 rounded-2xl border border-slate-300 shadow-sm p-8 sm:p-10 space-y-6 print:border-none print:shadow-none print:p-0 print:m-0 font-sans">
        {/* Hospital Letterhead Header */}
        <div className="border-b-2 border-slate-800 pb-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <HospitalLogoIcon className="h-16 w-16" />
            <div>
              <h2 className="text-lg font-bold tracking-tight text-slate-800 uppercase">
                Maitri Ayurvedic Medical College & Hospital
              </h2>
              <p className="text-xs text-slate-600 font-medium">
                Anjora, G.E. Road, Durg, Chhattisgarh — 491001
              </p>
              <p className="text-[11px] text-slate-500">
                Recognized by NCISM, New Delhi & Affiliated to Pt. Deendayal Upadhyay Memorial Health Sciences University
              </p>
              <p className="text-[11px] text-slate-500 font-mono">
                Phone: +91 788 2623456 | Email: hospital@maitriayurveda.in
              </p>
            </div>
          </div>

          <div className="text-right shrink-0">
            <div className="inline-block px-3 py-1 bg-slate-100 rounded-lg border border-slate-300 font-mono font-bold text-xs">
              CASE NO: {record.case_number}
            </div>
            <div className="text-[10px] text-slate-500 mt-1 font-mono">
              Date: {new Date(record.created_at).toLocaleDateString()}
            </div>
          </div>
        </div>

        {/* Slip Title & Legal Disclaimer Notice */}
        <div className="text-center space-y-1">
          <h3 className="text-base font-bold tracking-wider uppercase text-slate-900 border-b border-slate-400 inline-block pb-0.5">
            Internal Hospital Birth Intimation Slip
          </h3>
          <p className="text-[10px] text-slate-500 italic max-w-xl mx-auto">
            (This document is an internal institutional intimation of birth issued by the hospital for administrative, clinical and birth-reporting records. This is NOT a civil birth certificate issued by the Registrar of Births and Deaths.)
          </p>
        </div>

        {/* Structured Birth Details Grid */}
        <div className="border border-slate-300 rounded-lg overflow-hidden text-xs">
          <div className="bg-slate-100 px-4 py-2 font-bold text-slate-800 border-b border-slate-300 uppercase tracking-wide text-[11px]">
            1. Newborn Particulars
          </div>
          <div className="grid grid-cols-2 divide-x divide-slate-300 p-3 gap-y-2">
            <div>
              <span className="text-slate-500">Name of Child:</span>{' '}
              <strong className="text-slate-900 font-semibold">{record.child_name || 'Baby of ' + record.mother_name}</strong>
            </div>
            <div className="pl-3">
              <span className="text-slate-500">Gender:</span>{' '}
              <strong className="text-slate-900 uppercase font-semibold">{record.gender}</strong>
            </div>
            <div>
              <span className="text-slate-500">Date of Birth:</span>{' '}
              <strong className="text-slate-900 font-semibold">{new Date(record.birth_date).toLocaleDateString('en-GB')}</strong>
            </div>
            <div className="pl-3">
              <span className="text-slate-500">Exact Time of Birth:</span>{' '}
              <strong className="text-slate-900 font-semibold">{record.birth_time}</strong>
            </div>
            <div>
              <span className="text-slate-500">Birth Weight:</span>{' '}
              <strong className="text-slate-900 font-semibold">{record.birth_weight_kg ? `${record.birth_weight_kg} kg` : 'Recorded in chart'}</strong>
            </div>
            <div className="pl-3">
              <span className="text-slate-500">Blood Group:</span>{' '}
              <strong className="text-slate-900 font-semibold">{record.blood_group || 'O+'}</strong>
            </div>
            {record.newborn_uhid && (
              <div className="col-span-2 pt-1 border-t border-slate-200">
                <span className="text-slate-500">Hospital Patient UHID:</span>{' '}
                <strong className="font-mono text-slate-900">{record.newborn_uhid}</strong>
              </div>
            )}
          </div>

          <div className="bg-slate-100 px-4 py-2 font-bold text-slate-800 border-y border-slate-300 uppercase tracking-wide text-[11px]">
            2. Parents Particulars
          </div>
          <div className="grid grid-cols-2 divide-x divide-slate-300 p-3 gap-y-2">
            <div>
              <span className="text-slate-500">Mother's Full Name:</span>{' '}
              <strong className="text-slate-900 font-semibold">{record.mother_name}</strong>
            </div>
            <div className="pl-3">
              <span className="text-slate-500">Mother's UHID:</span>{' '}
              <span className="font-mono text-slate-900">{record.mother_uhid || '—'}</span>
            </div>
            <div>
              <span className="text-slate-500">Father's Full Name:</span>{' '}
              <strong className="text-slate-900 font-semibold">{record.father_name || '—'}</strong>
            </div>
            <div className="pl-3">
              <span className="text-slate-500">Contact Number:</span>{' '}
              <span className="font-mono text-slate-900">{record.contact_mobile}</span>
            </div>
            <div className="col-span-2 pt-1 border-t border-slate-200">
              <span className="text-slate-500">Residential Address:</span>{' '}
              <span className="text-slate-900">{record.address || 'Anjora, Durg, CG'}</span>
            </div>
          </div>

          <div className="bg-slate-100 px-4 py-2 font-bold text-slate-800 border-y border-slate-300 uppercase tracking-wide text-[11px]">
            3. Obstetric & Delivery Certification
          </div>
          <div className="grid grid-cols-2 divide-x divide-slate-300 p-3 gap-y-2">
            <div>
              <span className="text-slate-500">Type of Delivery:</span>{' '}
              <strong className="text-slate-900 font-semibold">
                {record.delivery_type === 'CESAREAN' ? 'Cesarean Section (LSCS)' : 'Normal Vaginal Delivery'}
              </strong>
            </div>
            <div className="pl-3">
              <span className="text-slate-500">Place of Delivery:</span>{' '}
              <span className="text-slate-900 font-semibold">Maitri Hospital Labor Room / OT</span>
            </div>
            <div className="col-span-2">
              <span className="text-slate-500">Attending Specialist:</span>{' '}
              <strong className="text-slate-900">{record.doctor_name || 'Dr. Diksha Singh (M.S. Prasuti Tantra)'}</strong>
            </div>
            <div className="col-span-2">
              <span className="text-slate-500">Clinical Remarks:</span>{' '}
              <span className="text-slate-800">{record.delivery_notes || 'Baby born in good condition. Neonatal cry present.'}</span>
            </div>
          </div>
        </div>

        {/* Institutional Signatures & Verification Stamp */}
        <div className="pt-12 grid grid-cols-2 gap-8 text-xs">
          <div className="text-center space-y-1">
            <div className="border-t border-slate-700 w-48 mx-auto pt-1 font-semibold text-slate-900">
              Dr. Diksha Singh
            </div>
            <div className="text-[10px] text-slate-500 font-medium">
              Attending Obstetrician & Gynecologist
            </div>
            <div className="text-[10px] text-slate-400">
              Prasuti Tantra Evam Stree Roga
            </div>
          </div>

          <div className="text-center space-y-1">
            <div className="border-t border-slate-700 w-48 mx-auto pt-1 font-semibold text-slate-900">
              Dr. Hiraman Das Banjare
            </div>
            <div className="text-[10px] text-slate-500 font-medium">
              Medical Superintendent / Principal
            </div>
            <div className="text-[10px] text-slate-400">
              Maitri Ayurvedic Medical College & Hospital
            </div>
          </div>
        </div>

        {/* Footer Audit Line */}
        <div className="border-t border-slate-300 pt-3 flex items-center justify-between text-[10px] text-slate-400 font-mono">
          <span>MCAH Record Reference ID: {record.id}</span>
          <span>Generated on: {new Date().toLocaleString()}</span>
        </div>
      </div>
    </div>
  )
}
