import React, { useState, useCallback } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useDropzone } from 'react-dropzone'
import { useMutation } from '@tanstack/react-query'
import toast from 'react-hot-toast'
import {
  Upload, FileText, X, ArrowRight, Building2,
  Loader2, CheckCircle, AlertCircle, ChevronLeft
} from 'lucide-react'
import { companiesAPI, documentsAPI, analysisAPI } from '../utils/api'

const DOC_TYPES = [
  { value: 'ANNUAL_REPORT', label: 'Annual Report' },
  { value: 'BALANCE_SHEET', label: 'Balance Sheet' },
  { value: 'INCOME_STATEMENT', label: 'Income Statement' },
  { value: 'CASH_FLOW', label: 'Cash Flow Statement' },
  { value: 'RATING_REPORT', label: 'Credit Rating Report' },
  { value: 'LEGAL_DOCUMENT', label: 'Legal/Litigation Doc' },
  { value: 'GST_RETURNS', label: 'GST Returns' },
]

const SECTORS = [
  'Manufacturing', 'Technology', 'Pharmaceuticals', 'Real Estate', 'Construction',
  'Retail', 'Hospitality', 'Textiles', 'Chemicals', 'Financial Services',
  'Telecom', 'Infrastructure', 'Power', 'Steel', 'Cement', 'FMCG', 'IT Services', 'Auto'
]

const STEPS = ['Company Info', 'Upload Documents', 'Run Analysis']

export default function NewApplication() {
  const navigate = useNavigate()
  const location = useLocation()
  const prefilled = location.state?.prefilledCompany

  const [step, setStep] = useState(0)
  const [company, setCompany] = useState({
    name: prefilled?.name || '',
    cin: prefilled?.cin || '',
    pan: prefilled?.pan || '',
    gstin: prefilled?.gstin || '',
    industry_sector: prefilled?.industry_sector || '',
    incorporation_date: prefilled?.incorporation_date?.split('T')[0] || '',
    registered_address: prefilled?.registered_address || '',
  })
  const [requestedAmount, setRequestedAmount] = useState('200000000')
  const [loanPurpose, setLoanPurpose] = useState('Working Capital & Capex Expansion')
  const [tenorMonths, setTenorMonths] = useState('60')
  const [files, setFiles] = useState([])
  const [createdCompany, setCreatedCompany] = useState(null)
  const [createdApp, setCreatedApp] = useState(null)

  const onDrop = useCallback((accepted) => {
    const newFiles = accepted.map(f => ({ file: f, id: Math.random().toString(36).slice(2) }))
    setFiles(prev => [...prev, ...newFiles])
  }, [])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { 'application/pdf': ['.pdf'], 'image/*': ['.png', '.jpg', '.jpeg'], 'application/vnd.ms-excel': ['.xls', '.xlsx'] },
    maxSize: 50 * 1024 * 1024
  })

  const removeFile = (id) => setFiles(prev => prev.filter(f => f.id !== id))

  const step1Mutation = useMutation({
    mutationFn: async () => {
      // Create company
      const comp = await companiesAPI.create(company)
      // Create application
      const app = await companiesAPI.createApplication(comp.id, {
        requested_amount: requestedAmount,
        loan_purpose: loanPurpose,
        tenor_months: tenorMonths
      })
      return { company: comp, application: app }
    },
    onSuccess: ({ company: comp, application: app }) => {
      setCreatedCompany(comp)
      setCreatedApp(app)
      setStep(1)
      toast.success('Application created!')
    },
    onError: (e) => toast.error(e.message)
  })

  const step2Mutation = useMutation({
    mutationFn: async () => {
      if (files.length === 0) return { skipped: true }
      const formData = new FormData()
      formData.append('applicationId', createdApp.id)
      formData.append('companyId', createdCompany.id)
      files.forEach(({ file }) => formData.append('documents', file))
      return documentsAPI.upload(formData)
    },
    onSuccess: () => {
      setStep(2)
      toast.success(files.length > 0 ? `${files.length} documents uploaded!` : 'Proceeding with demo data')
    },
    onError: (e) => toast.error(e.message)
  })

  const step3Mutation = useMutation({
    mutationFn: async () => {
      return analysisAPI.runFull({
        applicationId: createdApp.id,
        companyId: createdCompany.id,
        companyName: createdCompany.name,
        requestedAmount
      })
    },
    onSuccess: () => {
      toast.success('Analysis complete!')
      navigate(`/analysis/${createdApp.id}`)
    },
    onError: (e) => {
      toast.error('Analysis failed: ' + e.message)
      // Navigate anyway to show partial results
      navigate(`/analysis/${createdApp.id}`)
    }
  })

  return (
    <div className="p-6 max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 mb-8">
        <button onClick={() => navigate('/')}
          className="p-2 rounded-lg transition-colors hover:bg-white/5"
          style={{ color: 'var(--text-muted)' }}>
          <ChevronLeft size={18} />
        </button>
        <div>
          <h1 className="text-2xl font-bold font-display text-white">New Credit Application</h1>
          <p className="text-sm mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            AI-powered corporate credit underwriting
          </p>
        </div>
      </div>

      {/* Step indicator */}
      <div className="flex items-center gap-2 mb-8">
        {STEPS.map((s, i) => (
          <React.Fragment key={s}>
            <div className="flex items-center gap-2">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                i < step ? 'bg-green-500 text-white' : i === step ? 'text-white' : 'text-gray-500'
              }`} style={i === step ? { background: 'linear-gradient(135deg, #6366f1, #8b5cf6)' } : i < step ? {} : { background: 'rgba(255,255,255,0.08)' }}>
                {i < step ? <CheckCircle size={14} /> : i + 1}
              </div>
              <span className="text-xs font-medium" style={{ color: i === step ? 'var(--text-primary)' : 'var(--text-muted)' }}>{s}</span>
            </div>
            {i < STEPS.length - 1 && <div className="flex-1 h-px" style={{ background: i < step ? 'var(--success)' : 'var(--border)' }} />}
          </React.Fragment>
        ))}
      </div>

      {/* Step 0: Company Info */}
      {step === 0 && (
        <div className="card space-y-5 animate-fade-in-up">
          <h2 className="font-semibold text-white">Company Information</h2>

          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-xs font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>
                Company Name *
              </label>
              <input
                value={company.name}
                onChange={e => setCompany(p => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Acme Industries Limited"
                className="w-full px-3 py-2.5 rounded-lg text-sm text-white placeholder-gray-600 outline-none transition-all"
                style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border)' }}
              />
            </div>

            {[
              { key: 'cin', label: 'CIN', placeholder: 'U74999MH2015PTC263415' },
              { key: 'pan', label: 'PAN', placeholder: 'AABCA1234B' },
              { key: 'gstin', label: 'GSTIN', placeholder: '27AABCA1234B1ZX' },
              { key: 'incorporation_date', label: 'Incorporation Date', placeholder: '', type: 'date' },
            ].map(({ key, label, placeholder, type }) => (
              <div key={key}>
                <label className="block text-xs font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>{label}</label>
                <input
                  type={type || 'text'}
                  value={company[key]}
                  onChange={e => setCompany(p => ({ ...p, [key]: e.target.value }))}
                  placeholder={placeholder}
                  className="w-full px-3 py-2.5 rounded-lg text-sm text-white placeholder-gray-600 outline-none"
                  style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border)' }}
                />
              </div>
            ))}

            <div>
              <label className="block text-xs font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>Industry Sector</label>
              <select
                value={company.industry_sector}
                onChange={e => setCompany(p => ({ ...p, industry_sector: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-lg text-sm text-white outline-none"
                style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border)' }}>
                <option value="">Select sector...</option>
                {SECTORS.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>

          <div className="border-t pt-5" style={{ borderColor: 'var(--border)' }}>
            <h3 className="font-medium text-white mb-4 text-sm">Loan Details</h3>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>Requested Amount (₹)</label>
                <input
                  type="number"
                  value={requestedAmount}
                  onChange={e => setRequestedAmount(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg text-sm text-white outline-none"
                  style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border)' }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>Tenor (months)</label>
                <input
                  type="number"
                  value={tenorMonths}
                  onChange={e => setTenorMonths(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg text-sm text-white outline-none"
                  style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border)' }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>Loan Purpose</label>
                <input
                  value={loanPurpose}
                  onChange={e => setLoanPurpose(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg text-sm text-white outline-none"
                  style={{ background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border)' }}
                />
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <button
              onClick={() => step1Mutation.mutate()}
              disabled={!company.name || step1Mutation.isPending}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-50 transition-all"
              style={{ background: 'linear-gradient(135deg, #6366f1, #8b5cf6)' }}>
              {step1Mutation.isPending ? <Loader2 size={15} className="animate-spin" /> : null}
              Continue <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}

      {/* Step 1: Upload Documents */}
      {step === 1 && (
        <div className="space-y-5 animate-fade-in-up">
          <div className="card">
            <h2 className="font-semibold text-white mb-4">Upload Financial Documents</h2>
            <p className="text-xs mb-5" style={{ color: 'var(--text-secondary)' }}>
              Upload PDFs of annual reports, financial statements, rating reports, or legal documents.
              Skip to use demo data.
            </p>

            <div {...getRootProps()}
              className="border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-all"
              style={{ borderColor: isDragActive ? 'var(--accent)' : 'rgba(99,102,241,0.2)', background: isDragActive ? 'rgba(99,102,241,0.05)' : 'transparent' }}>
              <input {...getInputProps()} />
              <Upload size={32} className="mx-auto mb-3 opacity-40 text-white" />
              <p className="text-sm text-white font-medium">
                {isDragActive ? 'Drop files here' : 'Drag & drop files here'}
              </p>
              <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                PDF, Excel, Images up to 50MB each
              </p>
              <div className="flex flex-wrap justify-center gap-2 mt-3">
                {DOC_TYPES.slice(0, 4).map(dt => (
                  <span key={dt.value} className="text-xs px-2 py-0.5 rounded"
                    style={{ background: 'rgba(99,102,241,0.1)', color: 'var(--accent-bright)', border: '1px solid rgba(99,102,241,0.2)' }}>
                    {dt.label}
                  </span>
                ))}
              </div>
            </div>

            {files.length > 0 && (
              <div className="mt-4 space-y-2">
                {files.map(({ file, id }) => (
                  <div key={id} className="flex items-center gap-3 px-3 py-2 rounded-lg"
                    style={{ background: 'rgba(255,255,255,0.04)', border: '1px solid var(--border)' }}>
                    <FileText size={16} style={{ color: 'var(--accent-bright)' }} />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-white truncate">{file.name}</div>
                      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {(file.size / 1024 / 1024).toFixed(2)} MB
                      </div>
                    </div>
                    <button onClick={() => removeFile(id)} style={{ color: 'var(--text-muted)' }}
                      className="hover:text-red-400 transition-colors">
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-between">
            <button onClick={() => setStep(0)}
              className="px-4 py-2 text-sm rounded-lg transition-colors"
              style={{ color: 'var(--text-secondary)', background: 'rgba(255,255,255,0.05)' }}>
              Back
            </button>
            <button
              onClick={() => step2Mutation.mutate()}
              disabled={step2Mutation.isPending}
              className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white disabled:opacity-50"
              style={{ background: 'linear-gradient(135deg, #6366f1, #8b5cf6)' }}>
              {step2Mutation.isPending ? <Loader2 size={15} className="animate-spin" /> : null}
              {files.length > 0 ? `Upload ${files.length} Files` : 'Skip & Use Demo Data'}
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}

      {/* Step 2: Run Analysis */}
      {step === 2 && (
        <div className="card animate-fade-in-up">
          <div className="text-center py-6">
            <div className="w-16 h-16 rounded-2xl mx-auto mb-4 flex items-center justify-center"
              style={{ background: 'linear-gradient(135deg, rgba(99,102,241,0.3), rgba(139,92,246,0.2))', border: '1px solid rgba(99,102,241,0.3)' }}>
              {step3Mutation.isPending
                ? <Loader2 size={28} className="animate-spin" style={{ color: 'var(--accent-bright)' }} />
                : step3Mutation.isSuccess
                ? <CheckCircle size={28} style={{ color: 'var(--success)' }} />
                : <Building2 size={28} style={{ color: 'var(--accent-bright)' }} />
              }
            </div>
            <h2 className="text-xl font-bold font-display text-white mb-2">
              {step3Mutation.isPending ? 'Running AI Analysis...' : step3Mutation.isSuccess ? 'Analysis Complete!' : 'Ready to Analyze'}
            </h2>
            <p className="text-sm mb-6" style={{ color: 'var(--text-secondary)' }}>
              {step3Mutation.isPending
                ? 'Extracting documents · Running research · Building graph · Calculating risk score'
                : `Company: ${createdCompany?.name}`}
            </p>

            {!step3Mutation.isPending && !step3Mutation.isSuccess && (
              <div className="space-y-2 mb-6 text-left max-w-sm mx-auto">
                {[
                  '📄 Extract financial data from documents',
                  '🔍 Run research agent (news + litigation)',
                  '🕸️ Build corporate relationship graph',
                  '🤖 Calculate ML credit risk score',
                  '⚠️ Generate early warning signals',
                  '📋 Create CAM report'
                ].map((item, i) => (
                  <div key={i} className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
                    <span>{item}</span>
                  </div>
                ))}
              </div>
            )}

            {step3Mutation.isPending && (
              <div className="space-y-2 mb-6 max-w-sm mx-auto">
                {['Document AI', 'Research Agent', 'Graph Engine', 'Risk Model', 'CAM Generator'].map((s, i) => (
                  <div key={s} className="flex items-center gap-3 text-xs">
                    <Loader2 size={12} className="animate-spin flex-shrink-0" style={{ color: 'var(--accent)' }} />
                    <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.08)' }}>
                      <div className="h-full rounded-full animate-shimmer" style={{ background: 'linear-gradient(90deg, var(--accent), var(--accent-bright))', width: '60%' }} />
                    </div>
                    <span style={{ color: 'var(--text-muted)' }}>{s}</span>
                  </div>
                ))}
              </div>
            )}

            {!step3Mutation.isSuccess && (
              <button
                onClick={() => step3Mutation.mutate()}
                disabled={step3Mutation.isPending}
                className="flex items-center gap-2 px-6 py-3 rounded-xl text-sm font-bold text-white mx-auto disabled:opacity-60"
                style={{ background: 'linear-gradient(135deg, #6366f1, #8b5cf6)' }}>
                {step3Mutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Zap size={16} />}
                {step3Mutation.isPending ? 'Analyzing...' : '🚀 Run Full AI Analysis'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
