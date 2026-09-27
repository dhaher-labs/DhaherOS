'use client'

import { useState } from 'react'
import ReactMarkdown from 'react-markdown'
import { Copy, Download, FileOutput } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useToast } from '@/hooks/use-toast'
import { useNexus } from '@/lib/store'

export function ArtifactPanel() {
  const { toast } = useToast()
  const mission = useNexus((s) => s.mission)
  const report = mission?.context.report
  const consensus = mission?.context.consensus
  const [copied, setCopied] = useState(false)

  const copy = async () => {
    if (!report) return
    try {
      await navigator.clipboard.writeText(report)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
      toast({ title: 'ARTIFACT COPIED', description: 'Report copied to clipboard.' })
    } catch {
      toast({ title: 'COPY BLOCKED', description: 'Clipboard permission denied.', variant: 'destructive' })
    }
  }

  const download = () => {
    if (!report) return
    const blob = new Blob([report], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `nexus-report-${(mission?.id ?? 'x').slice(0, 8)}.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <section aria-label="Mission artifact" className="rounded-xl border border-zinc-800 bg-zinc-900/50 p-4">
      <div className="mb-3 flex items-center gap-2">
        <h2 className="flex items-center gap-2 font-mono text-xs font-bold tracking-[0.2em] text-zinc-300">
          <FileOutput className="h-4 w-4 text-orange-400" /> MISSION ARTIFACT
        </h2>
        {report && (
          <div className="ml-auto flex gap-1.5">
            <Button
              variant="outline"
              size="sm"
              onClick={copy}
              className="h-7 border-zinc-700 px-2 font-mono text-[10px] tracking-widest text-zinc-400 hover:text-zinc-200"
            >
              <Copy className="mr-1 h-3 w-3" /> {copied ? 'COPIED' : 'COPY'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={download}
              className="h-7 border-zinc-700 px-2 font-mono text-[10px] tracking-widest text-zinc-400 hover:text-zinc-200"
            >
              <Download className="mr-1 h-3 w-3" /> .MD
            </Button>
          </div>
        )}
      </div>

      {consensus && (
        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-lime-300/25 bg-lime-300/5 px-3 py-2">
          <span className="font-mono text-[11px] font-bold tracking-widest text-lime-300">
            COUNCIL · {consensus.score}/100
          </span>
          <span className="text-[11.5px] text-zinc-300">{consensus.verdict}</span>
          {consensus.dissent && (
            <span className="w-full font-mono text-[10.5px] text-rose-300/90">⚖ dissent preserved: {consensus.dissent}</span>
          )}
        </div>
      )}

      {report ? (
        <div className="nexus-scroll max-h-[520px] overflow-y-auto pr-1">
          <div className="md-report">
            <ReactMarkdown>{report}</ReactMarkdown>
          </div>
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-zinc-800 px-4 py-10 text-center">
          <p className="font-mono text-[12px] tracking-widest text-zinc-600">NO ARTIFACT YET</p>
          <p className="mt-1 text-[11px] text-zinc-700">
            {mission?.status === 'running'
              ? 'council is working — artifact assembles at SYNTHESIS phase'
              : 'launch a mission — the final report lands here'}
          </p>
        </div>
      )}
    </section>
  )
}
