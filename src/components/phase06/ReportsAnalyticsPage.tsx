import { useEffect, useState } from 'react';
import { Bot, Download, RefreshCw, Sparkles } from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  fetchPhase06AdvisoryRequest,
  fetchPhase06Snapshot,
} from '../../services/phase06Service';
import { Locale } from '../../types/domain';
import { DataClassificationMode, ScopedRecordRef } from '../../types/hermes';
import { ModuleId } from '../../types/navigation';
import { Phase06AiAdvisory, Phase06Snapshot } from '../../types/phase06';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';

interface ReportsAnalyticsPageProps {
  locale: Locale;
  dataScope: DataClassificationMode;
  onNavigateModule: (moduleId: ModuleId) => void;
  onScopeChange?: (scope: ScopedRecordRef) => void;
}

function safeCsvCell(value: string | number): string {
  const str = String(value);
  const formulaSafe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${formulaSafe.replace(/"/g, '""')}"`;
}

export function ReportsAnalyticsPage({
  locale,
  dataScope,
  onScopeChange,
}: ReportsAnalyticsPageProps) {
  const t = getTranslations(locale);
  const p = t.phase06;

  const [snapshot, setSnapshot] = useState<Phase06Snapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAdvisor, setBusyAdvisor] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [advisory, setAdvisory] = useState<Phase06AiAdvisory | null>(null);

  const loadSnapshot = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const next = await fetchPhase06Snapshot();
      setSnapshot(next);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to load analytics rollups.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSnapshot();
  }, []);

  useEffect(() => {
    if (!onScopeChange || !snapshot) return;
    onScopeChange({
      recordType: 'workspace',
      recordId: 'reports:executive-bi',
      taskType: 'workspace_assist',
      screenName: p.reportsTitle,
      label: p.reportsTitle,
      openDraftSnapshot: {
        totalExportedMt: snapshot.summary.totalExportedMt,
        totalRevenueUsd: snapshot.summary.totalRevenueUsd,
        avgActualMarginPct: snapshot.summary.avgActualMarginPct,
        corridorsCount: snapshot.corridorAnalytics.length,
        suppliersCount: snapshot.supplierPerformance.length,
      },
    });
  }, [onScopeChange, snapshot, p.reportsTitle]);

  const downloadCsv = (filename: string, headers: string[], rows: (string | number)[][]) => {
    const csvLines = [
      headers.map(safeCsvCell).join(','),
      ...rows.map((r) => r.map(safeCsvCell).join(',')),
    ].join('\n');
    const blob = new Blob(['\uFEFF' + csvLines], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportCorridors = () => {
    if (!snapshot) return;
    downloadCsv(
      'export_corridor_performance.csv',
      ['Corridor', 'Country', 'Shipments', 'Volume (MT)', 'Revenue (USD)', 'Gross Profit (USD)', 'Avg Margin %'],
      snapshot.corridorAnalytics.map((c) => [
        c.corridor,
        c.destinationCountry,
        c.shipmentsCount,
        c.volumeMt,
        c.revenueUsd,
        c.grossProfitUsd,
        c.avgMarginPct,
      ])
    );
  };

  const handleExportSuppliers = () => {
    if (!snapshot) return;
    downloadCsv(
      'supplier_quality_scorecard.csv',
      ['Supplier', 'GGN', 'QC Lots', 'Avg Defect %', 'MRL Pass %', 'Avg Pack Yield %'],
      snapshot.supplierPerformance.map((s) => [
        s.supplierName,
        s.ggnNumber,
        s.lotsCount,
        s.avgDefectPct,
        s.mrlPassRatePct,
        s.avgPackingYieldPct,
      ])
    );
  };

  const handleAdvisory = async () => {
    setBusyAdvisor(true);
    setErrorMsg(null);
    try {
      const res = await fetchPhase06AdvisoryRequest(
        'reports_analytics',
        dataScope
      );
      setAdvisory(res);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to run BI narrative.'
      );
    } finally {
      setBusyAdvisor(false);
    }
  };

  if (loading && !snapshot) {
    return (
      <div className="rounded-xl border border-[#E2E8F0] bg-white px-6 py-12 text-center text-sm text-[#475569]">
        Loading...
      </div>
    );
  }

  const netWorkingCapital = snapshot
    ? Math.round((snapshot.summary.arOpenUsd - snapshot.summary.apOpenUsd) * 100) /
      100
    : 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
            {p.reportsTitle}
          </h1>
          <p className="mt-1 text-sm text-[#475569]">{p.reportsSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportCorridors}
            disabled={!snapshot}
            className="whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{p.exportCorridorCsvBtn}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleExportSuppliers}
            disabled={!snapshot}
            className="whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{p.exportSupplierCsvBtn}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleAdvisory}
            disabled={busyAdvisor}
            className="whitespace-nowrap shrink-0"
          >
            <Sparkles className="h-3.5 w-3.5 text-[#0D9488]" />
            <span>{busyAdvisor ? p.advisorRunning : p.runAdvisorBtn}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={loadSnapshot}
            disabled={loading}
            className="whitespace-nowrap shrink-0"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{p.refreshBtn}</span>
          </Button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs font-medium text-[#991B1B]"
        >
          {errorMsg}
        </div>
      )}

      {/* KPI Strip */}
      {snapshot && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            {
              label: p.kpiTotalExportMt,
              value: `${snapshot.summary.totalExportedMt.toLocaleString('en-US')} MT`,
              tone: 'text-[#0F2942]',
            },
            {
              label: p.kpiCorridorCount,
              value: String(snapshot.corridorAnalytics.length),
              tone: 'text-[#0D9488]',
            },
            {
              label: p.kpiSupplierCount,
              value: String(snapshot.supplierPerformance.length),
              tone: 'text-[#0F172A]',
            },
            {
              label: p.kpiNetWorkingCapital,
              value: `$${netWorkingCapital.toLocaleString('en-US')}`,
              tone:
                netWorkingCapital >= 0 ? 'text-[#059669]' : 'text-[#B91C1C]',
            },
          ].map((k) => (
            <Card key={k.label}>
              <CardContent className="px-4 py-3.5">
                <div className="text-[11px] font-medium text-[#64748B]">
                  {k.label}
                </div>
                <div
                  className={`mt-1 text-2xl font-bold tabular-nums tracking-tight ${k.tone}`}
                >
                  {k.value}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* AI Narrative */}
      {advisory && (
        <Card>
          <CardContent className="p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-semibold text-[#0F2942]">
                <Bot className="h-4 w-4 text-[#0D9488]" />
                <span>{p.runAdvisorBtn}</span>
              </div>
              <span className="font-mono text-[11px] text-[#64748B]">
                {advisory.providerLabel}
              </span>
            </div>
            <p className="text-[#0F172A] leading-relaxed">{advisory.summary}</p>
            {advisory.risks.length > 0 && (
              <ul className="list-disc ps-4 space-y-0.5 text-[#991B1B]">
                {advisory.risks.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            )}
            {advisory.recommendations.length > 0 && (
              <ul className="list-disc ps-4 space-y-0.5 text-[#334155]">
                {advisory.recommendations.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {/* Corridor Volume & Margin Table */}
      {snapshot && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{p.corridorTableTitle}</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                  <th className="py-2 pe-3 text-start font-medium">{p.corridorCol}</th>
                  <th className="py-2 pe-3 text-start font-medium">{p.countryCol}</th>
                  <th className="py-2 pe-3 text-end font-medium">{p.shipmentsCol}</th>
                  <th className="py-2 pe-3 text-end font-medium">{p.volumeMtCol}</th>
                  <th className="py-2 pe-3 text-end font-medium">{p.revenueCol}</th>
                  <th className="py-2 pe-3 text-end font-medium">{p.profitCol}</th>
                  <th className="py-2 text-end font-medium">{p.marginCol}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {snapshot.corridorAnalytics.map((row) => (
                  <tr key={row.corridor} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 pe-3 font-medium text-[#0F172A]">
                      {row.corridor}
                    </td>
                    <td className="py-2.5 pe-3 text-[#475569]">
                      {row.destinationCountry}
                    </td>
                    <td className="py-2.5 pe-3 text-end font-mono tabular-nums text-[#0F172A]">
                      {row.shipmentsCount}
                    </td>
                    <td className="py-2.5 pe-3 text-end font-mono tabular-nums text-[#0F172A]">
                      {row.volumeMt.toFixed(2)}
                    </td>
                    <td className="py-2.5 pe-3 text-end font-mono tabular-nums text-[#0F172A]">
                      ${row.revenueUsd.toLocaleString('en-US')}
                    </td>
                    <td className="py-2.5 pe-3 text-end font-mono tabular-nums font-semibold text-[#059669]">
                      ${row.grossProfitUsd.toLocaleString('en-US')}
                    </td>
                    <td className="py-2.5 text-end font-mono tabular-nums font-semibold text-[#0D9488]">
                      {row.avgMarginPct}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {/* Supplier Quality & Yield Table */}
      {snapshot && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">{p.supplierTableTitle}</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-start text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[#64748B]">
                  <th className="py-2 pe-3 text-start font-medium">{p.supplierCol}</th>
                  <th className="py-2 pe-3 text-start font-medium">{p.ggnCol}</th>
                  <th className="py-2 pe-3 text-end font-medium">{p.lotsCol}</th>
                  <th className="py-2 pe-3 text-end font-medium">{p.defectCol}</th>
                  <th className="py-2 pe-3 text-end font-medium">{p.mrlRateCol}</th>
                  <th className="py-2 text-end font-medium">{p.yieldCol}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {snapshot.supplierPerformance.map((sup) => (
                  <tr key={sup.supplierName} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 pe-3 font-medium text-[#0F172A]">
                      {sup.supplierName}
                    </td>
                    <td className="py-2.5 pe-3 font-mono text-[#475569]">
                      {sup.ggnNumber}
                    </td>
                    <td className="py-2.5 pe-3 text-end font-mono tabular-nums text-[#0F172A]">
                      {sup.lotsCount}
                    </td>
                    <td className="py-2.5 pe-3 text-end font-mono tabular-nums text-[#B45309]">
                      {sup.avgDefectPct}%
                    </td>
                    <td
                      className={`py-2.5 pe-3 text-end font-mono tabular-nums font-semibold ${
                        sup.mrlPassRatePct < 100
                          ? 'text-[#B91C1C]'
                          : 'text-[#059669]'
                      }`}
                    >
                      {sup.mrlPassRatePct}%
                    </td>
                    <td className="py-2.5 text-end font-mono tabular-nums text-[#0D9488]">
                      {sup.avgPackingYieldPct > 0 ? `${sup.avgPackingYieldPct}%` : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
