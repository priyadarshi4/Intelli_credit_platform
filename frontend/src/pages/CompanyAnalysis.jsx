import React, { useState, useEffect } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import {
  RadialBarChart, RadialBar, BarChart, Bar, XAxis, YAxis,
  Tooltip, ResponsiveContainer, LineChart, Line, CartesianGrid, Legend
} from 'recharts'
import {
  AlertTriangle, CheckCircle, XCircle, Clock, TrendingUp,
  TrendingDown, FileText, MessageSquare, GitFork, ArrowRight,
  ChevronLeft, RefreshCw, Download, Zap, Info
} from 'lucide-react'
import { analysisAPI, reportsAPI } from '../utils/api'
import toast from 'react-hot-toast'

const RISK_COLORS = {
  LOW: '#10b981',
  MODERATE: '#f59e0b',
  HIGH: '#f97316',
  VERY_HIGH: '#ef4444',
  CRITICAL: '#dc2626'
}

const DECISION_CONFIG = {
  APPROVE: { color: '#10b981', bg: 'rgba(16,185,129,0.12)', border: 'rgba(16,185,129,0.3)', icon: CheckCircle, label: 'APPROVE' },
  REJECT: { color: '#ef4444', bg: 'rgba(239,68,68,0.12)', border: 'rgba(239,68,68,0.3)', icon: XCircle, label: 'REJECT' },
  CONDITIONAL: { color: '#f59e0b', bg: 'rgba(245,158,11,0.12)', border: 'rgba(245,158,11,0.3)', icon: AlertTriangle, label: 'CONDITIONAL' },
  REVIEW: { color: '#6366f1', bg: 'rgba(99,102,241,0.12)', border: 'rgba(99,102,241,0.3)', icon: Clock, label: 'REVIEW' },
}

function RiskGauge({ score, band }) {
  const color = RISK_COLORS[band] || '#6366f1'
  const r = 80
  const circumference = 2 * Math.PI * r
  const arc = circumference * 0.75
  const offset = arc - (score / 100) * arc

  return (
    <div className="flex flex-col items-center">
      <div className="relative">
        <svg width={220} height={160} viewBox="0 0 220 160">
          {/* Gradient defs */}
          <defs>
            <linearGradient id="gaugeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="33%" stopColor="#f59e0b" />
              <stop offset="66%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#ef4444" />
            </linearGradient>
          </defs>
          {/* Background arc */}
          <circle cx={110} cy={120} r={r} fill="none"
            stroke="rgba(255,255,255,0.06)" strokeWidth={18}
            strokeDasharray={`${arc} ${circumference}`}
            strokeDashoffset={-circumference * 0.125}
            strokeLinecap="round"
            transform="rotate(-225, 110, 120)" />
          {/* Score arc */}
          <circle cx={110} cy={120} r={r} fill="none"
            stroke={color} strokeWidth={18}
            strokeDasharray={`${arc} ${circumference}`}
            strokeDashoffset={offset}
            strokeLinecap="round"
            transform="rotate(-225, 110, 120)"
            style={{ transition: 'stroke-dashoffset 1s ease, stroke 0.5s' }}
            opacity={0.9} />
          {/* Score text */}
          <text x={110} y={115} textAnchor="middle" fill="white"
            fontSize={40} fontWeight="bold" fontFamily="JetBrains Mono, monospace">
            {score}
          </text>
          <text x={110} y={135} textAnchor="middle" fill={color} fontSize={11} fontWeight="600">
            {band} RISK
          </text>
        </svg>
      </div>
    </div>
  )
}

function FiveCsChart({ scores }) {
  const data = Object.entries(scores).map(([key, val]) => ({
    name: key.charAt(0).toUpperCase() + key.slice(1),
    score: val,
    fill: val >= 70 ? '#10b981' : val >= 50 ? '#f59e0b' : '#ef4444'
  }))

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 5, right: 10, bottom: 5, left: -20 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
        <XAxis dataKey="name" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
        <YAxis domain={[0, 100]} tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
        <Tooltip
          contentStyle={{ background: '#12103a', border: '1px solid rgba(99,102,241,0.3)', borderRadius: 8, color: 'white', fontSize: 12 }}
          cursor={{ fill: 'rgba(99,102,241,0.05)' }} />
        <Bar dataKey="score" radius={[4, 4, 0, 0]}
          label={{ position: 'top', fontSize: 10, fill: '#94a3b8' }}>
          {data.map((entry, index) => (
            <rect key={index} fill={entry.fill} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  )
}

function FeatureImportanceChart({ features }) {
  const data = Object.entries(features)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 8)
    .map(([key, val]) => ({
      name: key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()).substring(0, 18),
      importance: Math.round(val * 100),
      fill: val > 0.15 ? '#ef4444' : val > 0.10 ? '#f97316' : '#6366f1'
    }))

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 20, bottom: 0, left: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
        <XAxis type="number" domain={[0, 25]} tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} />
        <YAxis type="category" dataKey="name" tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false} width={130} />
        <Tooltip contentStyle={{ background: '#12103a', border: '1px solid rgba(99,102,241,0.3)', borderRadius: 8, color: 'white', fontSize: 12 }}
          formatter={(v) => [`${v}%`, 'Importance']} />
        <Bar dataKey="importance" radius={[0, 4, 4, 0]} fill="#6366f1" />
      </BarChart>
    </ResponsiveContainer>
  )
}

function MetricCard({ label, value, sub, color = 'var(--text-primary)', trend, small }) {
  return (
    <div className="card" style={{ padding: small ? '14px 16px' : '18px 20px' }}>
      <div className="text-xs font-medium mb-1.5 uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>{label}</div>
      <div className="font-bold font-mono" style={{ color, fontSize: small ? 18 : 22 }}>{value}</div>
      {sub && <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>{sub}</div>}
      {trend !== undefined && (
        <div className={`flex items-center gap-1 text-xs mt-1 ${trend >= 0 ? 'text-green-400' : 'text-red-400'}`}>
          {trend >= 0 ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
          {Math.abs(trend).toFixed(1)}%
        </div>
      )}
    </div>
  )
}

const fmt = (n) => n ? `₹${(n / 10000000).toFixed(1)}Cr` : 'N/A'
const pct = (n) => n ? `${(n * 100).toFixed(1)}%` : 'N/A'

export default function CompanyAnalysis() {
  const { applicationId } = useParams()
  const navigate = useNavigate()
  const qc = useQueryClient()

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['analysis', applicationId],
    queryFn: () => analysisAPI.getResults(applicationId),
    retry: 1
  })

  const reRunMutation = useMutation({
    mutationFn: async () => {
      if (!data?.application) throw new Error('Application not loaded')
      return analysisAPI.runFull({
        applicationId,
        companyId: data.application.company_id,
        companyName: data.application.company_name,
        requestedAmount: data.application.requested_amount
      })
    },
    onSuccess: () => { qc.invalidateQueries(['analysis', applicationId]); toast.success('Re-analysis complete!') },
    onError: (e) => { qc.invalidateQueries(['analysis', applicationId]); toast.error(e.message) }
  })

  const camMutation = useMutation({
    mutationFn: () => reportsAPI.generateCAM(applicationId),
    onSuccess: (result) => {
      toast.success('CAM report generated!')
      navigate(`/cam/${applicationId}`)
    },
    onError: (e) => toast.error(e.message)
  })

  if (isLoading) return (
    <div className="p-6 flex items-center justify-center h-full">
      <div className="text-center">
        <div className="w-12 h-12 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p style={{ color: 'var(--text-secondary)' }}>Loading analysis...</p>
      </div>
    </div>
  )

  if (error) return (
    <div className="p-6">
      <div className="card text-center py-12">
        <AlertTriangle size={32} className="mx-auto mb-3 text-yellow-400" />
        <p className="text-white mb-2">Analysis not available</p>
        <p className="text-sm mb-4" style={{ color: 'var(--text-muted)' }}>{error.message}</p>
        <button onClick={() => navigate('/')} className="px-4 py-2 text-sm rounded-lg"
          style={{ background: 'rgba(99,102,241,0.15)', color: 'var(--accent-bright)' }}>
          Back to Dashboard
        </button>
      </div>
    </div>
  )

  const app = data?.application
  const risk = data?.riskAssessment
  const financials = data?.financials || []
  const signals = data?.earlyWarningSignals || []
  const research = data?.researchFindings || []
  const latestFin = financials[0] || {}
  const decision = risk?.decision
  const decisionCfg = DECISION_CONFIG[decision] || DECISION_CONFIG.REVIEW
  const DecisionIcon = decisionCfg.icon

  const fiveCsScores = risk ? {
    character: risk.character_score,
    capacity: risk.capacity_score,
    capital: risk.capital_score,
    collateral: risk.collateral_score,
    conditions: risk.conditions_score
  } : {}

  const fullReport = risk?.full_report || {}

  return (
    <div className="p-6 space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/')}
            className="p-2 rounded-lg hover:bg-white/5 transition-colors"
            style={{ color: 'var(--text-muted)' }}>
            <ChevronLeft size={18} />
          </button>
          <div>
            <h1 className="text-2xl font-bold font-display text-white">
              {app?.company_name || 'Company Analysis'}
            </h1>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {app?.industry_sector} · Application ID: {applicationId?.slice(0, 8)}...
              · {app?.status}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => refetch()}
            className="p-2 rounded-lg hover:bg-white/5 transition-colors"
            style={{ color: 'var(--text-muted)', border: '1px solid var(--border)' }}>
            <RefreshCw size={15} />
          </button>
          <button onClick={() => reRunMutation.mutate()}
            disabled={reRunMutation.isPending}
            className="flex items-center gap-2 px-3 py-2 text-xs rounded-lg transition-all"
            style={{ background: 'rgba(99,102,241,0.15)', color: 'var(--accent-bright)', border: '1px solid rgba(99,102,241,0.3)' }}>
            <Zap size={13} />
            {reRunMutation.isPending ? 'Analyzing...' : 'Re-run Analysis'}
          </button>
          <button onClick={() => camMutation.mutate()}
            disabled={camMutation.isPending}
            className="flex items-center gap-2 px-3 py-2 text-xs rounded-lg font-semibold text-white"
            style={{ background: 'linear-gradient(135deg, #6366f1, #8b5cf6)' }}>
            <Download size={13} />
            {camMutation.isPending ? 'Generating...' : 'Generate CAM'}
          </button>
        </div>
      </div>

      {/* No risk assessment yet */}
      {!risk && (
        <div className="card text-center py-10">
          <Clock size={32} className="mx-auto mb-3" style={{ color: 'var(--warning)' }} />
          <p className="text-white font-medium mb-2">Analysis Not Yet Run</p>
          <p className="text-sm mb-4" style={{ color: 'var(--text-muted)' }}>
            Run the analysis pipeline to generate risk scores and recommendations.
          </p>
          <button onClick={() => reRunMutation.mutate()} disabled={reRunMutation.isPending}
            className="flex items-center gap-2 px-5 py-2.5 text-sm rounded-lg font-bold text-white mx-auto"
            style={{ background: 'linear-gradient(135deg, #6366f1, #8b5cf6)' }}>
            <Zap size={15} />
            {reRunMutation.isPending ? 'Running...' : 'Run AI Analysis'}
          </button>
        </div>
      )}

      {risk && (
        <>
          {/* Top row: Decision + Risk Gauge + Key Metrics */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

            {/* Decision Box */}
            <div className="card" style={{ background: decisionCfg.bg, border: `1px solid ${decisionCfg.border}` }}>
              <div className="flex items-center gap-2 mb-3">
                <DecisionIcon size={18} style={{ color: decisionCfg.color }} />
                <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: decisionCfg.color }}>
                  AI Recommendation
                </span>
              </div>
              <div className="text-4xl font-bold font-display mb-3" style={{ color: decisionCfg.color }}>
                {decisionCfg.label}
              </div>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span style={{ color: 'var(--text-secondary)' }}>Recommended Limit</span>
                  <span className="font-mono font-bold text-white">{fmt(risk.recommended_limit)}</span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: 'var(--text-secondary)' }}>Interest Rate</span>
                  <span className="font-mono font-bold text-white">
                    {risk.recommended_rate ? `${risk.recommended_rate}%` : 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: 'var(--text-secondary)' }}>Default Prob.</span>
                  <span className="font-mono font-bold" style={{ color: decisionCfg.color }}>
                    {risk.default_probability ? `${(risk.default_probability * 100).toFixed(1)}%` : 'N/A'}
                  </span>
                </div>
              </div>
              <div className="mt-4 pt-3 border-t text-xs" style={{ borderColor: `${decisionCfg.color}30`, color: 'var(--text-muted)' }}>
                {risk.recommendation_rationale?.split('|').slice(0, 2).join(' | ')}
              </div>
            </div>

            {/* Risk Gauge */}
            <div className="card flex flex-col items-center justify-center">
              <div className="text-xs font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--text-muted)' }}>
                ML Risk Score
              </div>
              <RiskGauge score={risk.ml_risk_score || 0} band={risk.risk_band || 'MODERATE'} />
              <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                Requested: {fmt(app?.requested_amount)}
              </div>
            </div>

            {/* Quick signals */}
            <div className="card space-y-3">
              <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Key Risk Signals
              </div>
              {[
                { label: 'Litigation Cases', val: risk.litigation_count, warn: 2 },
                { label: 'Negative News', val: risk.negative_news_count, warn: 5 },
                { label: 'Promoter Risk', val: risk.promoter_risk_score, warn: 60, suffix: '/100' },
                { label: 'Sector Risk', val: risk.sector_risk_score, warn: 60, suffix: '/100' },
              ].map(({ label, val, warn, suffix }) => (
                <div key={label} className="flex items-center justify-between">
                  <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>{label}</span>
                  <span className="font-mono font-bold text-sm"
                    style={{ color: val >= warn ? 'var(--danger)' : val >= warn * 0.6 ? 'var(--warning)' : 'var(--success)' }}>
                    {val ?? 'N/A'}{suffix || ''}
                  </span>
                </div>
              ))}
              <div className="border-t pt-3 flex gap-2 flex-wrap" style={{ borderColor: 'var(--border)' }}>
                <button onClick={() => navigate(`/timeline/${applicationId}`)}
                  className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded transition-all"
                  style={{ background: 'rgba(99,102,241,0.1)', color: 'var(--accent-bright)', border: '1px solid rgba(99,102,241,0.2)' }}>
                  <TrendingUp size={11} /> Timeline
                </button>
                <button onClick={() => navigate(`/copilot/${applicationId}`)}
                  className="flex items-center gap-1 text-xs px-2.5 py-1.5 rounded transition-all"
                  style={{ background: 'rgba(99,102,241,0.1)', color: 'var(--accent-bright)', border: '1px solid rgba(99,102,241,0.2)' }}>
                  <MessageSquare size={11} /> Copilot
                </button>
              </div>
            </div>
          </div>

          {/* Financial Summary */}
          {latestFin.revenue && (
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wider mb-3" style={{ color: 'var(--text-muted)' }}>
                Financial Summary — FY{latestFin.fiscal_year}
              </h2>
              <div className="grid grid-cols-2 lg:grid-cols-4 xl:grid-cols-6 gap-3">
                <MetricCard label="Revenue" value={fmt(latestFin.revenue)} small />
                <MetricCard label="Net Profit" value={fmt(latestFin.net_profit)}
                  color={latestFin.net_profit > 0 ? 'var(--success)' : 'var(--danger)'} small />
                <MetricCard label="EBITDA Margin" value={pct(latestFin.ebitda_margin)}
                  color={latestFin.ebitda_margin > 0.15 ? 'var(--success)' : latestFin.ebitda_margin > 0.08 ? 'var(--warning)' : 'var(--danger)'} small />
                <MetricCard label="Debt/Assets" value={pct(latestFin.debt_to_assets)}
                  color={latestFin.debt_to_assets < 0.5 ? 'var(--success)' : latestFin.debt_to_assets < 0.7 ? 'var(--warning)' : 'var(--danger)'} small />
                <MetricCard label="Interest Coverage" value={latestFin.interest_coverage ? `${latestFin.interest_coverage.toFixed(2)}x` : 'N/A'}
                  color={latestFin.interest_coverage > 3 ? 'var(--success)' : latestFin.interest_coverage > 1.5 ? 'var(--warning)' : 'var(--danger)'} small />
                <MetricCard label="Current Ratio" value={latestFin.current_ratio ? latestFin.current_ratio.toFixed(2) : 'N/A'}
                  color={latestFin.current_ratio > 1.5 ? 'var(--success)' : latestFin.current_ratio > 1 ? 'var(--warning)' : 'var(--danger)'} small />
              </div>
            </div>
          )}

          {/* Historical Financials Chart */}
          {financials.length > 1 && (
            <div className="card">
              <h3 className="text-sm font-semibold text-white mb-4">Historical Financial Trends</h3>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={financials.slice().reverse()} margin={{ top: 5, right: 10, bottom: 5, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" />
                  <XAxis dataKey="fiscal_year" tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 10 }} axisLine={false} tickLine={false}
                    tickFormatter={v => `₹${(v / 10000000).toFixed(0)}Cr`} />
                  <Tooltip contentStyle={{ background: '#12103a', border: '1px solid rgba(99,102,241,0.3)', borderRadius: 8, color: 'white', fontSize: 12 }}
                    formatter={(v, name) => [`₹${(v / 10000000).toFixed(2)}Cr`, name]} />
                  <Legend wrapperStyle={{ fontSize: 11, color: '#94a3b8' }} />
                  <Line type="monotone" dataKey="revenue" stroke="#6366f1" strokeWidth={2} dot={{ fill: '#6366f1', r: 4 }} name="Revenue" />
                  <Line type="monotone" dataKey="net_profit" stroke="#10b981" strokeWidth={2} dot={{ fill: '#10b981', r: 4 }} name="Net Profit" />
                  <Line type="monotone" dataKey="long_term_debt" stroke="#ef4444" strokeWidth={2} dot={{ fill: '#ef4444', r: 4 }} name="LT Debt" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Five Cs + Feature Importance */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="card">
              <h3 className="text-sm font-semibold text-white mb-4">Five Cs of Credit</h3>
              {Object.keys(fiveCsScores).length > 0 ? (
                <FiveCsChart scores={fiveCsScores} />
              ) : (
                <div className="h-48 flex items-center justify-center" style={{ color: 'var(--text-muted)' }}>
                  Run analysis to see Five Cs scores
                </div>
              )}
            </div>
            <div className="card">
              <h3 className="text-sm font-semibold text-white mb-4">Feature Importance (XAI)</h3>
              {risk.feature_importance && Object.keys(risk.feature_importance).length > 0 ? (
                <FeatureImportanceChart features={risk.feature_importance} />
              ) : (
                <div className="h-48 flex items-center justify-center" style={{ color: 'var(--text-muted)' }}>
                  Feature importance not available
                </div>
              )}
            </div>
          </div>

          {/* Early Warning Signals */}
          {signals.length > 0 && (
            <div className="card">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                  <AlertTriangle size={15} style={{ color: 'var(--warning)' }} />
                  Early Warning Signals
                </h3>
                <button onClick={() => navigate(`/timeline/${applicationId}`)}
                  className="text-xs flex items-center gap-1" style={{ color: 'var(--accent-bright)' }}>
                  Full Timeline <ArrowRight size={12} />
                </button>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {signals.slice(0, 6).map((sig, i) => {
                  const severityColors = { CRITICAL: '#dc2626', HIGH: '#ef4444', MEDIUM: '#f59e0b', LOW: '#10b981' }
                  const color = severityColors[sig.severity] || '#6366f1'
                  return (
                    <div key={i} className="flex items-start gap-3 px-3 py-2.5 rounded-lg"
                      style={{ background: `${color}0d`, border: `1px solid ${color}20` }}>
                      <div className="w-2 h-2 rounded-full mt-1.5 flex-shrink-0" style={{ background: color }} />
                      <div>
                        <div className="text-xs font-medium" style={{ color }}>
                          {sig.signal_type?.replace(/_/g, ' ')} — {sig.severity}
                        </div>
                        <div className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                          {sig.description}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Action Bar */}
          <div className="flex flex-wrap gap-3 pt-2">
            {[
              { label: 'Risk Timeline', icon: TrendingUp, to: `/timeline/${applicationId}` },
              { label: 'Corporate Graph', icon: GitFork, to: `/graph/${applicationId}` },
              { label: 'CAM Report', icon: FileText, to: `/cam/${applicationId}` },
              { label: 'Credit Copilot', icon: MessageSquare, to: `/copilot/${applicationId}` },
            ].map(({ label, icon: Icon, to }) => (
              <button key={to} onClick={() => navigate(to)}
                className="flex items-center gap-2 px-4 py-2 text-sm rounded-lg transition-all"
                style={{ background: 'rgba(99,102,241,0.1)', color: 'var(--accent-bright)', border: '1px solid rgba(99,102,241,0.2)' }}>
                <Icon size={14} />
                {label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
