import React, { useState, useEffect, useRef, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Search, User, Check, ChevronDown, X, Phone, UserPlus, ArrowRightLeft } from 'lucide-react'

export interface PatientComboboxItem {
  id: string
  full_name: string
  uhid: string
  mobile?: string
  gender?: string
  age?: number | string
}

interface PatientComboboxProps {
  patients: PatientComboboxItem[]
  value: string
  onChange: (patientId: string, patient?: PatientComboboxItem) => void
  label?: string
  required?: boolean
  disabled?: boolean
  placeholder?: string
  hint?: string
  className?: string
}

export function PatientCombobox({
  patients,
  value,
  onChange,
  label = 'Select Registered Patient',
  required = false,
  disabled = false,
  placeholder = 'Search by Patient Name, UHID, or Mobile number...',
  hint,
  className = '',
}: PatientComboboxProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [query, setQuery] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  // Find currently selected patient
  const selectedPatient = useMemo(() => {
    return patients.find((p) => p.id === value)
  }, [patients, value])

  // Filter patients based on query
  const filteredPatients = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) {
      // Return top 30 patients initially
      return patients.slice(0, 30)
    }

    return patients.filter((p) => {
      const name = (p.full_name || '').toLowerCase()
      const uhid = (p.uhid || '').toLowerCase()
      const mobile = (p.mobile || '').replace(/\D/g, '')
      const cleanQ = q.replace(/\D/g, '')

      const nameMatch = name.includes(q)
      const uhidMatch = uhid.includes(q)
      const mobileMatch = cleanQ.length > 0 && mobile.includes(cleanQ)

      return nameMatch || uhidMatch || mobileMatch
    }).slice(0, 50)
  }, [patients, query])

  // Handle clicking outside to close
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Focus input when opened
  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus()
    }
  }, [isOpen])

  const handleSelect = (patient: PatientComboboxItem) => {
    onChange(patient.id, patient)
    setIsOpen(false)
    setQuery('')
  }

  const handleClear = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation()
    onChange('', undefined)
    setQuery('')
    setIsOpen(true)
  }

  // Get initials for avatar
  const getInitials = (name: string) => {
    if (!name) return 'P'
    const parts = name.trim().split(/\s+/)
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase()
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  }

  return (
    <div className={`space-y-1.5 ${className}`} ref={containerRef}>
      {/* Label and Hint */}
      {(label || hint) && (
        <div className="flex items-center justify-between">
          {label && (
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              {label} {required && <span className="text-rose-500">*</span>}
            </label>
          )}
          {hint && <span className="text-[11px] text-muted-foreground">{hint}</span>}
        </div>
      )}

      {/* Hidden input for HTML form validation */}
      <input
        type="text"
        value={value}
        onChange={() => {}}
        required={required}
        tabIndex={-1}
        className="sr-only"
        aria-hidden="true"
      />

      {/* When a patient is selected and dropdown is closed: show sleek card */}
      {selectedPatient && !isOpen ? (
        <div className="relative flex items-center justify-between gap-3 p-3.5 rounded-xl border border-teal-500/40 bg-teal-50/50 dark:bg-teal-950/20 dark:border-teal-500/30 transition-all hover:border-teal-500">
          <div className="flex items-center gap-3 min-w-0">
            {/* Initials Avatar */}
            <div className="h-10 w-10 shrink-0 rounded-full bg-gradient-to-br from-teal-500 to-emerald-600 text-white font-bold text-sm flex items-center justify-center shadow-sm">
              {getInitials(selectedPatient.full_name)}
            </div>

            {/* Patient Info */}
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                  {selectedPatient.full_name}
                </span>
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-mono font-bold bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 shadow-2xs">
                  UHID: {selectedPatient.uhid}
                </span>
                {selectedPatient.gender && (
                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-200/60 dark:bg-slate-700 text-slate-600 dark:text-slate-300 capitalize">
                    {selectedPatient.age ? `${selectedPatient.age}y • ` : ''}{selectedPatient.gender}
                  </span>
                )}
              </div>

              {selectedPatient.mobile && (
                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  <Phone className="h-3 w-3 text-slate-400" />
                  <span>{selectedPatient.mobile}</span>
                </div>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={disabled}
              onClick={() => setIsOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-teal-700 dark:text-teal-300 bg-white dark:bg-slate-800 border border-teal-200 dark:border-teal-800 hover:bg-teal-50 dark:hover:bg-teal-900/40 transition-colors shadow-2xs cursor-pointer"
            >
              <ArrowRightLeft className="h-3.5 w-3.5" />
              <span>Change</span>
            </button>
            <button
              type="button"
              disabled={disabled}
              onClick={handleClear}
              title="Remove patient selection"
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      ) : (
        /* Search Combobox Input */
        <div className="relative">
          <div
            className={`flex items-center w-full rounded-xl border bg-slate-50 dark:bg-slate-900/60 transition-all ${
              isOpen
                ? 'border-primary ring-2 ring-primary/20 bg-white dark:bg-slate-900 shadow-sm'
                : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
            }`}
          >
            <div className="pl-3.5 pr-2 text-slate-400 shrink-0">
              <Search className="h-4 w-4" />
            </div>

            <input
              ref={inputRef}
              type="text"
              disabled={disabled}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                if (!isOpen) setIsOpen(true)
              }}
              onFocus={() => setIsOpen(true)}
              placeholder={placeholder}
              className="w-full py-2.5 pr-2 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
            />

            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 mr-1 cursor-pointer"
                title="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              disabled={disabled}
              onClick={() => setIsOpen(!isOpen)}
              className="pr-3 pl-1 py-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {/* Floating Dropdown Menu */}
          {isOpen && (
            <div className="absolute top-full left-0 right-0 mt-1.5 z-50 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden animate-in fade-in-50 zoom-in-95 duration-100">
              {/* Dropdown Header Summary */}
              <div className="px-3 py-2 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>
                  {query ? (
                    <>Matching: <strong>{filteredPatients.length}</strong> patient{filteredPatients.length === 1 ? '' : 's'}</>
                  ) : (
                    <>Recent registered patients ({filteredPatients.length} shown)</>
                  )}
                </span>
                <Link
                  to={`/admin/patients/new${query ? `?name=${encodeURIComponent(query)}` : ''}`}
                  className="text-primary font-bold hover:underline inline-flex items-center gap-1"
                >
                  <UserPlus className="h-3 w-3" />
                  + New Patient
                </Link>
              </div>

              {/* Patient List */}
              <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredPatients.length > 0 ? (
                  filteredPatients.map((p) => {
                    const isSelected = p.id === value
                    return (
                      <div
                        key={p.id}
                        onClick={() => handleSelect(p)}
                        className={`px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-teal-50/80 dark:bg-teal-950/40 text-teal-900 dark:text-teal-200'
                            : 'hover:bg-slate-50 dark:hover:bg-slate-800/70 text-slate-800 dark:text-slate-200'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          {/* Circle Avatar */}
                          <div
                            className={`h-8 w-8 shrink-0 rounded-full flex items-center justify-center font-bold text-xs ${
                              isSelected
                                ? 'bg-teal-600 text-white'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {getInitials(p.full_name)}
                          </div>

                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-semibold text-sm truncate">{p.full_name}</span>
                              <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 font-bold text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                {p.uhid}
                              </span>
                            </div>
                            <div className="flex items-center gap-3 text-xs text-slate-400 dark:text-slate-500 mt-0.5">
                              {p.mobile && (
                                <span className="flex items-center gap-1">
                                  <Phone className="h-3 w-3" /> {p.mobile}
                                </span>
                              )}
                              {(p.gender || p.age) && (
                                <span>
                                  {p.age ? `${p.age}y` : ''} {p.gender ? `• ${p.gender}` : ''}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {isSelected && (
                          <div className="h-6 w-6 rounded-full bg-teal-500 text-white flex items-center justify-center shrink-0">
                            <Check className="h-3.5 w-3.5" />
                          </div>
                        )}
                      </div>
                    )
                  })
                ) : (
                  <div className="p-6 text-center">
                    <User className="h-8 w-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                    <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                      No patients found matching "{query}"
                    </p>
                    <p className="text-xs text-slate-400 dark:text-slate-500 mt-1 mb-3">
                      Try searching with another name, mobile number, or full UHID.
                    </p>
                    <Link
                      to={`/admin/patients/new${query ? `?name=${encodeURIComponent(query)}` : ''}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-primary text-white hover:bg-primary/90 transition-colors"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      Register New Patient Now
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

