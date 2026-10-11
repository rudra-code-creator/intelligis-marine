'use client'

import { jsPDF } from 'jspdf'
import { getMap } from '@/components/map/registry'
import { ASSET_CLASS_META } from '@/lib/sim/assets'
import type { AnalysisResult } from '@/lib/engine/types'

type LegendItem = { label: string; color: string; kind: 'swatch' | 'dot' | 'line' } | { label: string; ramp: string[] }

function legendFor(r: AnalysisResult): LegendItem[] {
  switch (r.kind) {
    case 'surge':
      return [
        { label: 'Flood depth 0 → 2.5 m', ramp: ['#22d3ee', '#3b82f6', '#4f47e4'] },
        ...r.data.byClass.filter((c) => c.exposed > 0).slice(0, 5).map((c) => ({ label: `${ASSET_CLASS_META[c.cls].label} (${c.exposed})`, color: `rgb(${ASSET_CLASS_META[c.cls].color.join(',')})`, kind: 'dot' as const })),
      ]
    case 'siting':
      return [
        { label: 'Suitability low → high', ramp: ['#0c2852', '#0e7490', '#2dd4bf', '#facc15', '#fb7185'] },
        { label: 'Excluded (MPA / fairway / depth)', color: 'rgba(120,30,50,0.6)', kind: 'swatch' },
        { label: 'Top-ranked site', color: '#facc15', kind: 'line' },
      ]
    case 'loitering':
      return [
        { label: 'High-risk loitering track', color: '#fb7185', kind: 'line' },
        { label: 'Loitering track', color: '#fbbf24', kind: 'line' },
        { label: 'Marine protected area', color: '#4ade80', kind: 'swatch' },
      ]
    case 'port':
      return [
        { label: 'Berth utilisation low → high', ramp: ['#0c2852', '#0e7490', '#2dd4bf', '#facc15', '#fb7185'] },
        { label: 'Anchorage', color: '#facc15', kind: 'swatch' },
      ]
    case 'dark':
      return [
        { label: 'Last report → reappearance', ramp: ['#fb7185', '#facc15'] },
        { label: 'Vessel live trail', color: '#38bdf8', kind: 'line' },
      ]
    default: {
      const exhaustive: never = r
      return exhaustive
    }
  }
}

/** Publication-style map: live map canvas + title, legend, north arrow, scale bar and datum note. */
export function composeMapImage(r: AnalysisResult): string | null {
  const map = getMap()
  if (!map) return null
  map.triggerRepaint()
  const src = map.getCanvas()
  const ratio = src.width / src.clientWidth
  const c = document.createElement('canvas')
  c.width = src.width
  c.height = src.height
  const ctx = c.getContext('2d')!
  ctx.drawImage(src, 0, 0)
  ctx.scale(ratio, ratio)
  const W = src.clientWidth, H = src.clientHeight

  const panel = (x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = 'rgba(6,19,42,0.88)'
    ctx.strokeStyle = 'rgba(116,160,200,0.35)'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.roundRect(x, y, w, h, 8)
    ctx.fill()
    ctx.stroke()
  }

  panel(14, 14, Math.min(520, W - 120), 66)
  ctx.fillStyle = '#2dd4bf'
  ctx.font = '600 10px Helvetica, Arial'
  ctx.fillText('INTELLIGIS MARINE · SHENZHEN MARINE TWIN', 26, 32)
  ctx.fillStyle = '#ffffff'
  ctx.font = '700 15px Helvetica, Arial'
  ctx.fillText(r.title, 26, 52)
  ctx.fillStyle = '#94a3b8'
  ctx.font = '9px Helvetica, Arial'
  ctx.fillText(`CGCS2000 (EPSG:4490) · heights NHD85 · confidence ${Math.round(r.confidence.value * 100)}% · ${new Date(r.createdAt).toLocaleString('en-AU')}`, 26, 69)

  const items = legendFor(r)
  const lh = 18
  const lw = 230
  const lhTotal = 30 + items.length * lh
  panel(14, H - lhTotal - 14, lw, lhTotal)
  ctx.fillStyle = '#94a3b8'
  ctx.font = '600 9px Helvetica, Arial'
  ctx.fillText('LEGEND', 26, H - lhTotal + 6)
  items.forEach((it, i) => {
    const y = H - lhTotal + 24 + i * lh
    if ('ramp' in it) {
      const g = ctx.createLinearGradient(26, 0, 66, 0)
      it.ramp.forEach((col, k) => g.addColorStop(k / (it.ramp.length - 1), col))
      ctx.fillStyle = g
      ctx.fillRect(26, y - 7, 40, 9)
    } else if (it.kind === 'dot') {
      ctx.fillStyle = it.color
      ctx.beginPath()
      ctx.arc(32, y - 2.5, 4.5, 0, Math.PI * 2)
      ctx.fill()
    } else if (it.kind === 'line') {
      ctx.strokeStyle = it.color
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.moveTo(26, y - 3)
      ctx.lineTo(58, y - 3)
      ctx.stroke()
    } else {
      ctx.fillStyle = it.color
      ctx.fillRect(26, y - 8, 32, 10)
    }
    ctx.fillStyle = '#e2e8f0'
    ctx.font = '11px Helvetica, Arial'
    ctx.fillText(it.label, 76, y)
  })

  const bearing = map.getBearing()
  panel(W - 62, 14, 48, 56)
  ctx.save()
  ctx.translate(W - 38, 46)
  ctx.rotate((-bearing * Math.PI) / 180)
  ctx.fillStyle = '#2dd4bf'
  ctx.beginPath()
  ctx.moveTo(0, -18)
  ctx.lineTo(8, 10)
  ctx.lineTo(0, 4)
  ctx.lineTo(-8, 10)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
  ctx.fillStyle = '#fff'
  ctx.font = '700 10px Helvetica, Arial'
  ctx.textAlign = 'center'
  ctx.fillText('N', W - 38, 26)
  ctx.textAlign = 'left'

  const lat = map.getCenter().lat
  const mPerPx = (40075016.686 * Math.cos((lat * Math.PI) / 180)) / (512 * 2 ** map.getZoom())
  const nice = [500, 1000, 2000, 5000, 10000, 20000, 50000]
  const meters = nice.find((m) => m / mPerPx > 80) ?? 50000
  const px = meters / mPerPx
  panel(W - px - 44, H - 52, px + 30, 38)
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(W - px - 29, H - 26)
  ctx.lineTo(W - 29, H - 26)
  ctx.moveTo(W - px - 29, H - 31)
  ctx.lineTo(W - px - 29, H - 21)
  ctx.moveTo(W - 29, H - 31)
  ctx.lineTo(W - 29, H - 21)
  ctx.stroke()
  ctx.fillStyle = '#e2e8f0'
  ctx.font = '10px Helvetica, Arial'
  ctx.fillText(meters >= 1000 ? `${meters / 1000} km` : `${meters} m`, W - px - 29, H - 34)

  return c.toDataURL('image/png')
}

function download(url: string, name: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
}

const slug = (r: AnalysisResult) => `intelligis-marine-${r.kind}-${new Date(r.createdAt).toISOString().slice(0, 16).replace(/[:T]/g, '')}`

export function exportPng(r: AnalysisResult) {
  const img = composeMapImage(r)
  if (img) download(img, `${slug(r)}.png`)
}

export function exportPipeline(r: AnalysisResult) {
  const payload = {
    engine: 'IntelliGIS Marine Spatial Reasoning Engine · R1-preview',
    generatedAt: new Date(r.createdAt).toISOString(),
    query: r.plan.intent.query,
    intent: { kind: r.kind, params: r.plan.intent.params, predicates: r.plan.intent.predicates, planner: r.plan.intent.provider },
    plan: r.plan.nodes,
    validation: r.checks,
    execution: r.steps.map((s) => ({ ...s, ms: Math.round(s.ms * 10) / 10 })),
    confidence: r.confidence,
    lineage: r.lineage,
    metrics: r.metrics,
  }
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  download(URL.createObjectURL(blob), `${slug(r)}.pipeline.json`)
}

export function exportPdf(r: AnalysisResult) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' })
  const PW = 297, PH = 210
  const header = (subtitle: string) => {
    doc.setFillColor(11, 29, 58)
    doc.rect(0, 0, PW, 22, 'F')
    doc.setFillColor(0, 135, 123)
    doc.rect(0, 22, PW, 1.2, 'F')
    doc.setTextColor(45, 212, 191)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.text('INTELLIGIS MARINE  ·  MARINE ANALYSIS REPORT', 12, 9)
    doc.setTextColor(255, 255, 255)
    doc.setFontSize(14)
    doc.text(subtitle, 12, 17)
    doc.setFontSize(8)
    doc.setTextColor(148, 163, 184)
    doc.text(new Date(r.createdAt).toLocaleString('en-AU'), PW - 12, 9, { align: 'right' })
    doc.text(`Run ${r.id}`, PW - 12, 15, { align: 'right' })
  }
  const footer = (n: number) => {
    doc.setFontSize(7)
    doc.setTextColor(120, 135, 155)
    doc.text('Demo build: AIS, sensor and registry feeds are simulated; terrain & bathymetry from AWS Terrain Tiles (SRTM / GEBCO / ETOPO1). Geometry computed deterministically; the LLM only plans.', 12, PH - 6)
    doc.text(`${n} / 2`, PW - 12, PH - 6, { align: 'right' })
  }

  header(r.title)
  const img = composeMapImage(r)
  const mapW = 182
  if (img) {
    const map = getMap()!
    const c = map.getCanvas()
    const h = Math.min(150, (mapW * c.height) / c.width)
    doc.addImage(img, 'PNG', 12, 30, mapW, h)
  }
  const x = 202
  let y = 32
  doc.setTextColor(15, 23, 42)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(0, 135, 123)
  doc.text('QUESTION', x, y)
  y += 4
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(30, 41, 59)
  doc.setFontSize(9)
  const q = doc.splitTextToSize(`"${r.plan.intent.query}"`, 84)
  doc.text(q, x, y)
  y += q.length * 4 + 4
  r.metrics.forEach((m, i) => {
    const cx = x + (i % 2) * 43
    const cy = y + Math.floor(i / 2) * 18
    doc.setFillColor(241, 245, 249)
    doc.roundedRect(cx, cy, 41, 16, 2, 2, 'F')
    doc.setFontSize(6.5)
    doc.setTextColor(100, 116, 139)
    doc.text(m.label.toUpperCase(), cx + 3, cy + 5)
    doc.setFontSize(12)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(11, 29, 58)
    doc.text(m.value, cx + 3, cy + 11.5)
    doc.setFont('helvetica', 'normal')
    if (m.sub) {
      doc.setFontSize(6)
      doc.setTextColor(100, 116, 139)
      doc.text(m.sub, cx + 3, cy + 14.5)
    }
  })
  y += Math.ceil(r.metrics.length / 2) * 18 + 4
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(0, 135, 123)
  doc.text('FINDINGS', x, y)
  y += 4
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(30, 41, 59)
  const lines = doc.splitTextToSize(r.narrative, 84)
  doc.text(lines, x, y)
  y += lines.length * 3.6 + 5
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(0, 135, 123)
  doc.text('CONFIDENCE', x, y)
  doc.setFontSize(14)
  doc.setTextColor(11, 29, 58)
  doc.text(`${Math.round(r.confidence.value * 100)}%`, x + 30, y + 1)
  y += 4
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7)
  doc.setTextColor(100, 116, 139)
  doc.text(doc.splitTextToSize(r.confidence.method, 84), x, y + 2)
  footer(1)

  doc.addPage()
  header('Pipeline, validation & lineage')
  let yy = 32
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(0, 135, 123)
  doc.text('EXECUTED PIPELINE (replayable)', 12, yy)
  yy += 5
  doc.setFontSize(7.5)
  r.steps.forEach((s, i) => {
    doc.setFont('courier', 'bold')
    doc.setTextColor(inserted(r, s.nodeId) ? 180 : 11, inserted(r, s.nodeId) ? 83 : 29, inserted(r, s.nodeId) ? 9 : 58)
    doc.text(`${String(i + 1).padStart(2, '0')} ${s.op}`, 12, yy)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(30, 41, 59)
    doc.text(doc.splitTextToSize(`${s.label} — ${s.summary}`, 108)[0], 46, yy)
    doc.setTextColor(100, 116, 139)
    doc.text(`${s.ms.toFixed(1)} ms`, 168, yy, { align: 'right' })
    yy += 5
  })
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.5)
  doc.setTextColor(11, 29, 58)
  doc.text(`Total ${r.elapsedMs.toFixed(0)} ms · ${r.steps.length} operators · orange = inserted by static validator`, 12, yy + 2)

  let vy = 32
  doc.setFontSize(9)
  doc.setTextColor(0, 135, 123)
  doc.text('STATIC VALIDATION', 180, vy)
  vy += 5
  r.checks.forEach((c) => {
    const col = c.status === 'pass' ? [0, 135, 123] : c.status === 'fixed' ? [217, 119, 6] : [190, 18, 60]
    doc.setFillColor(col[0], col[1], col[2])
    doc.circle(181.5, vy - 1.1, 1.1, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.5)
    doc.setTextColor(11, 29, 58)
    doc.text(`${c.label} (${c.status})`, 185, vy)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(71, 85, 105)
    const l = doc.splitTextToSize(c.detail, 100)
    doc.text(l, 185, vy + 3.5)
    vy += 4 + l.length * 3.3
  })

  let ly = Math.max(yy + 12, vy + 6)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(0, 135, 123)
  doc.text('DATA LINEAGE', 12, ly)
  ly += 5
  doc.setFontSize(7)
  doc.setTextColor(100, 116, 139)
  ;['Source', 'Mode', 'Records', 'CRS', 'Vertical datum', 'Epoch'].forEach((h, i) => doc.text(h, [12, 92, 118, 168, 205, 240][i], ly))
  ly += 4
  r.lineage.forEach((l) => {
    doc.setTextColor(30, 41, 59)
    ;[l.name, l.mode, l.records, l.crs, l.vdatum, l.epoch].forEach((v, i) => doc.text(doc.splitTextToSize(String(v), [78, 24, 48, 35, 33, 45][i])[0], [12, 92, 118, 168, 205, 240][i], ly))
    ly += 4.2
  })
  footer(2)
  doc.save(`${slug(r)}.pdf`)
}

function inserted(r: AnalysisResult, nodeId: string): boolean {
  return !!r.plan.nodes.find((n) => n.id === nodeId)?.inserted
}
