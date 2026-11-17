import { useState, useEffect } from 'react'
import { useParams, Link, useSearchParams } from 'react-router-dom'
import { api } from '../../../lib/api'
import { Home, ArrowLeft, Printer, AlertCircle, User, Stethoscope, Users, Calendar, MapPin, Phone, FileCheck2 } from 'lucide-react'
import { toast } from 'sonner'
import type { DeathRecord } from './DeathRecords'
import { HospitalLogoIcon } from '../../../components/AdminLayout'

export default function DeathRecordDetail() {
  const { id } = useParams<{ id: string }>()
  const [searchParams] = useSearchParams()
  const autoPrint = searchParams.get('print') === 'true'

  const [record, setRecord] = useState<DeathRecord | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    async function loadDetail() {
      if (!id) return
      setLoading(true)
      try {
        const res = await api.get(`/records/death/${id}`)
        if (res.data.success) {
          setRecord(res.data.data)
        }
      } catch (err: any) {
        toast.error('Failed to load death record: ' + (err.response?.data?.error || err.message))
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
        <span>Loading death record...</span>
      </div>
    )
  }

  if (!record) {
    return (
      <div className="p-8 text-center space-y-4">
        <AlertCircle className="h-10 w-10 text-rose-500 mx-auto" />
        <h2 className="text-lg font-semibold text-foreground">Death Record Not Found</h2>
        <Link to="/admin/records/death" className="text-xs text-primary hover:underline">
          Return to Death Records List
        </Link>
      </div>
    )
  }

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-6 pb-12">
      {/* ── Screen Only: Header & Navigation ── */}
      <div className="print:hidden space-y-4">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
          <Link to="/admin" className="hover:text-primary transition-colors flex items-center gap-1">
            <Home className="h-3.5 w-3.5" />
            <span>Dashboard</span>
          </Link>
          <span>/</span>
          <Link to="/admin/records/death" className="hover:text-primary transition-colors">
            Death Records
          </Link>
          <span>/</span>
          <span className="text-foreground font-semibold">Case #{record.case_number}</span>
        </div>

        <div className="bg-card border border-border rounded-2xl p-4 sm:p-5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="h-11 w-11 rounded-xl bg-slate-100 dark:bg-slate-800 border border-border flex items-center justify-center shrink-0 text-slate-700 dark:text-slate-200">
              <FileCheck2 className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-foreground">
                  Death Record #{record.case_number}
                </h1>
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-border">
                  {record.admission_no ? `IPD · ${record.admission_no}` : 'OPD / Casualty'}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Internal Hospital Mortality &amp; Medical Certification of Cause of Death
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              to="/admin/records/death"
              className="group inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-xs hover:border-primary/40 hover:bg-primary/5 hover:text-primary transition-all"
            >
              <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" />
              <span>Back to List</span>
            </Link>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition shadow-xs cursor-pointer active:scale-95"
            >
              <Printer className="h-4 w-4" />
              <span>Print Mortality Slip</span>
            </button>
          </div>
        </div>
      </div>

      {/* ── Screen Summary Cards ── */}
      <div className="print:hidden grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
        {/* Patient Card */}
        <div className="bg-card text-card-foreground rounded-2xl border border-border p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
              Deceased Particulars
            </span>
            <div className="h-8 w-8 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <User className="h-4 w-4" />
            </div>
          </div>
          <div>
            <div className="text-base font-bold text-foreground leading-snug">{record.patient_name}</div>
            <div className="text-muted-foreground mt-1 flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-md bg-muted text-foreground font-medium">
                {record.gender}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-muted text-foreground font-medium">
                {record.age} yrs
              </span>
            </div>
          </div>
          <div className="pt-2 border-t border-border/70 space-y-1 text-muted-foreground">
            {record.patient_uhid && (
              <div className="flex items-center justify-between">
                <span>UHID</span>
                <span className="font-mono font-semibold text-foreground">{record.patient_uhid}</span>
              </div>
            )}
            {record.admission_no && (
              <div className="flex items-center justify-between">
                <span>IPD Adm</span>
                <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">{record.admission_no}</span>
              </div>
            )}
          </div>
        </div>

        {/* Cause Card */}
        <div className="bg-card text-card-foreground rounded-2xl border border-border p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
              Mortality Details
            </span>
            <div className="h-8 w-8 rounded-lg bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400 flex items-center justify-center">
              <Stethoscope className="h-4 w-4" />
            </div>
          </div>
          <div className="text-sm font-bold text-foreground leading-snug">
            {record.cause_of_death_primary}
          </div>
          <div className="pt-2 border-t border-border/70 space-y-1.5 text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>
                <strong className="text-foreground">{new Date(record.death_date).toLocaleDateString('en-GB')}</strong> at {record.death_time}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span>Place: <strong className="text-foreground">{record.place_of_death?.replace('_', ' ')}</strong></span>
            </div>
            <div className="truncate">
              Doctor: <strong className="text-foreground">{record.doctor_name}</strong>
            </div>
          </div>
        </div>

        {/* Informant Card */}
        <div className="bg-card text-card-foreground rounded-2xl border border-border p-5 space-y-3 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] uppercase tracking-wider text-muted-foreground font-semibold">
              Next of Kin / Handover
            </span>
            <div className="h-8 w-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <div>
            <div className="text-base font-bold text-foreground leading-snug">{record.guardian_name}</div>
            <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-muted text-foreground font-medium">
              {record.guardian_relation}
            </span>
          </div>
          <div className="pt-2 border-t border-border/70 space-y-1.5 text-muted-foreground">
            <div className="flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <span className="font-mono font-semibold text-foreground">{record.contact_mobile}</span>
            </div>
            {record.address && (
              <div className="flex items-start gap-1.5">
                <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400 mt-0.5" />
                <span className="line-clamp-2">{record.address}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ── Printable Official Death Intimation Slip (A4 Letterhead) ── */}
      <div className="bg-white text-slate-900 rounded-2xl border border-slate-200 border-t-4 border-t-[#1e3a5f] shadow-sm p-6 sm:p-10 space-y-6 print:border-none print:shadow-none print:p-0 print:m-0 font-sans">
        {/* Hospital Letterhead Header */}
        <div className="border-b-2 border-slate-800 pb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <HospitalLogoIcon className="h-16 w-16 shrink-0" />
            <div>
              <h2 className="text-lg font-extrabold tracking-tight text-slate-900 uppercase">
                Maitri Ayurvedic Medical College &amp; Hospital
              </h2>
              <p className="text-xs text-slate-600 font-medium">
                Anjora, G.E. Road, Durg, Chhattisgarh — 491001
              </p>
              <p className="text-[11px] text-slate-500">
                Recognized by NCISM, New Delhi &amp; Affiliated to Pt. Deendayal Upadhyay Memorial Health Sciences University
              </p>
              <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                Phone: +91 788 2623456 | Email: hospital@maitriayurveda.in
              </p>
            </div>
          </div>

          <div className="sm:text-right shrink-0">
            <div className="inline-block px-3.5 py-1.5 bg-slate-50 rounded-lg border border-slate-300 font-mono font-bold text-xs text-slate-900">
              MORTALITY NO: {record.case_number}
            </div>
            <div className="text-[11px] text-slate-500 mt-1.5 font-mono">
              Issued: {new Date(record.created_at).toLocaleDateString('en-GB')}
            </div>
          </div>
        </div>

        {/* Slip Title & Legal Disclaimer Notice */}
        <div className="text-center space-y-1.5 bg-slate-50/80 border border-slate-200 rounded-xl py-3 px-4">
          <h3 className="text-sm sm:text-base font-bold tracking-wider uppercase text-slate-900">
            Internal Hospital Death Intimation &amp; Cause of Death Summary
          </h3>
          <p className="text-[10px] text-slate-500 italic max-w-2xl mx-auto leading-relaxed">
            (This document is an internal institutional intimation of mortality issued by the hospital for administrative, mortuary and clinical records. This is NOT a civil death certificate issued by the Registrar of Births and Deaths.)
          </p>
        </div>

        {/* Structured Mortality Details Grid */}
        <div className="space-y-5 text-xs">
          {/* Section 1 */}
          <div className="border border-slate-300 rounded-xl overflow-hidden">
            <div className="bg-slate-100 px-5 py-3 font-bold text-slate-800 border-b border-slate-300 uppercase tracking-wider text-[11px]">
              1. Deceased Patient Particulars
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 sm:divide-x divide-slate-200">
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Full Name of Deceased</span>
                <strong className="text-slate-900 font-semibold text-sm">{record.patient_name}</strong>
              </div>
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Gender / Age</span>
                <strong className="text-slate-900 font-semibold text-sm">{record.gender}, {record.age} years</strong>
              </div>
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Patient Hospital UHID</span>
                <span className="font-mono text-slate-900 font-semibold text-sm">{record.patient_uhid || '—'}</span>
              </div>
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">IPD Admission Number</span>
                <span className="font-mono text-slate-900 font-semibold text-sm">{record.admission_no || 'Non-IPD / Casualty'}</span>
              </div>
              <div className="sm:col-span-2 px-5 py-3.5 flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Residential Address</span>
                <span className="text-slate-900 font-medium">{record.address || 'Durg / Bhilai, Chhattisgarh'}</span>
              </div>
            </div>
          </div>

          {/* Section 2 */}
          <div className="border border-slate-300 rounded-xl overflow-hidden">
            <div className="bg-slate-100 px-5 py-3 font-bold text-slate-800 border-b border-slate-300 uppercase tracking-wider text-[11px]">
              2. Medical Event Particulars &amp; Cause of Death
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 sm:divide-x divide-slate-200">
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Date of Death</span>
                <strong className="text-slate-900 font-semibold text-sm">{new Date(record.death_date).toLocaleDateString('en-GB')}</strong>
              </div>
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Exact Time of Death</span>
                <strong className="text-slate-900 font-semibold text-sm">{record.death_time}</strong>
              </div>
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Place of Death</span>
                <strong className="text-slate-900 font-semibold text-sm">{record.place_of_death?.replace('_', ' ')}</strong>
              </div>
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Autopsy / Post-Mortem</span>
                <span className="text-slate-900 font-semibold text-sm">{record.is_autopsy_requested ? 'Yes (Requested)' : 'No'}</span>
              </div>
              <div className="sm:col-span-2 px-5 py-3.5 border-b border-slate-200 flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Immediate / Primary Cause</span>
                <strong className="text-slate-900 font-semibold text-sm leading-relaxed">{record.cause_of_death_primary}</strong>
              </div>
              {record.cause_of_death_secondary && (
                <div className="sm:col-span-2 px-5 py-3.5 border-b border-slate-200 flex flex-col gap-1">
                  <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Antecedent / Secondary Causes</span>
                  <span className="text-slate-800 font-medium leading-relaxed">{record.cause_of_death_secondary}</span>
                </div>
              )}
              <div className="sm:col-span-2 px-5 py-3.5 flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Certifying Medical Officer</span>
                <strong className="text-slate-900 font-semibold text-sm">{record.doctor_name}</strong>
              </div>
            </div>
          </div>

          {/* Section 3 */}
          <div className="border border-slate-300 rounded-xl overflow-hidden">
            <div className="bg-slate-100 px-5 py-3 font-bold text-slate-800 border-b border-slate-300 uppercase tracking-wider text-[11px]">
              3. Body Handover &amp; Next of Kin Particulars
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 sm:divide-x divide-slate-200">
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Handed Over To</span>
                <strong className="text-slate-900 font-semibold text-sm">{record.guardian_name}</strong>
              </div>
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Relationship</span>
                <strong className="text-slate-900 font-semibold text-sm">{record.guardian_relation}</strong>
              </div>
              <div className="px-5 py-3.5 border-b sm:border-b-0 border-slate-200 flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Contact Number</span>
                <span className="font-mono text-slate-900 font-semibold text-sm">{record.contact_mobile}</span>
              </div>
              <div className="px-5 py-3.5 flex flex-col gap-1">
                <span className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">Belongings Handed Over</span>
                <span className="text-slate-900 font-medium text-sm">Acknowledged by relative</span>
              </div>
            </div>
          </div>
        </div>

        {/* Institutional Signatures & Verification Stamp */}
        <div className="pt-12 grid grid-cols-2 gap-8 text-xs">
          <div className="text-center space-y-1">
            <div className="border-t border-slate-700 w-48 mx-auto pt-1 font-semibold text-slate-900">
              {record.doctor_name || 'Dr. Hiraman Das Banjare'}
            </div>
            <div className="text-[10px] text-slate-500 font-medium">
              Certifying Medical Officer
            </div>
            <div className="text-[10px] text-slate-400">
              Maitri Ayurvedic Medical College & Hospital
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
