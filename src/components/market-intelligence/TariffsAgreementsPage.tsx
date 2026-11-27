import { AlertTriangle, CheckCircle2, Percent, ShieldCheck } from 'lucide-react';
import { getTranslations } from '../../i18n';
import {
  computeEffectiveTariffRate,
  MarketIntelligenceState,
} from '../../services/marketIntelligenceService';
import { Locale } from '../../types/domain';
import { TariffSchedule } from '../../types/marketIntelligence';
import { ModuleId } from '../../types/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table';
import { MarketModuleShell } from './MarketModuleShell';

interface TariffsAgreementsPageProps {
  locale: Locale;
  state: MarketIntelligenceState;
  onNavigate: (moduleId: ModuleId) => void;
  onToggleTariffFlag: (
    tariffId: string,
    flag: 'agreementVerified' | 'hsVerified' | 'rulesOfOriginVerified'
  ) => void;
}

export function TariffsAgreementsPage({
  locale,
  state,
  onNavigate,
  onToggleTariffFlag,
}: TariffsAgreementsPageProps) {
  const t = getTranslations(locale);

  const renderCheckToggle = (
    tariff: TariffSchedule,
    flag: 'agreementVerified' | 'hsVerified' | 'rulesOfOriginVerified',
    label: string
  ) => {
    const active = tariff[flag];
    return (
      <button
        type="button"
        onClick={() => onToggleTariffFlag(tariff.id, flag)}
        className={
          active
            ? 'inline-flex items-center gap-1 rounded border border-[#A7F3D0] bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-medium text-[#065F46]'
            : 'inline-flex items-center gap-1 rounded border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-medium text-[#92400E]'
        }
      >
        {active ? <CheckCircle2 className="h-3 w-3" /> : <AlertTriangle className="h-3 w-3" />}
        <span>{label}</span>
      </button>
    );
  };

  return (
    <MarketModuleShell
      locale={locale}
      activeSubId="mi_tariffs"
      title={t.modules.mi_tariffs.title}
      subtitle={t.modules.mi_tariffs.shortDesc}
      originName={state.settings.defaultExportOriginName}
      onNavigate={onNavigate}
    >
      {/* Governance Warning Banner */}
      <div className="flex items-start gap-2.5 rounded-md border border-[#BAE6FD] bg-[#F0F9FF] px-3.5 py-2.5 text-xs text-[#0369A1]">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          {locale === 'ar'
            ? 'قاعدة التحقق الثلاثي: لا يُسمح باحتساب التعريفة التفضيلية تلقائياً (0%) إلا عند التحقق من (١) الاتفاقية (٢) رمز HS (٣) شهادة وقواعد المنشأ معاً.'
            : 'Strict 3-Check Verification Gate: Preferential tariff reduction is automatically blocked (falling back to MFN) unless Agreement Status, HS Classification, AND Rules of Origin eligibility are all verified.'}
        </span>
      </div>

      {/* Active Trade Agreements */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {state.tradeAgreements.map((ag) => (
          <Card key={ag.id}>
            <CardHeader className="py-3">
              <CardTitle className="text-xs font-bold">
                {locale === 'ar' ? ag.arabicName : ag.name}
              </CardTitle>
              <CardDescription>
                {ag.signatoryOrigin} → {ag.partnerRegionOrCountry}
              </CardDescription>
            </CardHeader>
            <CardContent className="p-4 pt-0 space-y-1.5 text-xs">
              <div>
                <span className="font-semibold text-[#0F172A]">Certificate: </span>
                <span className="text-[#334155]">{ag.certificateRequired}</span>
              </div>
              <div className="text-[#475569]">{ag.rulesOfOriginSummary}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Tariff Schedules Table with Interactive 3-Flag Verification */}
      <Card>
        <CardHeader className="py-3.5">
          <CardTitle className="flex items-center gap-2">
            <Percent className="h-4 w-4 text-[#0D9488]" />
            <span>Tariff Schedules & Preferential Verification Matrix</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Destination</TableHead>
                <TableHead>HS Code</TableHead>
                <TableHead>MFN Rate</TableHead>
                <TableHead>Pref. Rate</TableHead>
                <TableHead>Effective Applied Rate</TableHead>
                <TableHead>3-Check Gate (Click to Toggle)</TableHead>
                <TableHead>Quota / Notes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.tariffs.map((tr) => {
                const dest = state.countries.find((c) => c.id === tr.countryId);
                const eff = computeEffectiveTariffRate(
                  tr,
                  state.settings.requireFullVerificationForPreferentialTariffs
                );
                return (
                  <TableRow key={tr.id}>
                    <TableCell className="font-semibold text-[#0F172A]">
                      {locale === 'ar' ? dest?.arabicName : dest?.name}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{tr.hsCode}</TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {tr.mfnRatePct !== null ? `${tr.mfnRatePct}%` : t.marketIntel.notReported}
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {tr.preferentialRatePct !== null
                        ? `${tr.preferentialRatePct}%`
                        : 'None'}
                    </TableCell>
                    <TableCell>
                      <span
                        className={
                          eff.rateBasis === 'preferential_verified'
                            ? 'font-semibold text-[#065F46] tabular-nums'
                            : 'font-semibold text-[#B45309] tabular-nums'
                        }
                      >
                        {eff.effectiveRatePct !== null
                          ? `${eff.effectiveRatePct}%`
                          : t.marketIntel.notReported}
                      </span>
                      <div className="text-[11px] text-[#64748B]">
                        {eff.preferentialBlockedReason ?? eff.rateBasis}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-1">
                        {renderCheckToggle(tr, 'agreementVerified', 'Agreement')}
                        {renderCheckToggle(tr, 'hsVerified', 'HS')}
                        {renderCheckToggle(tr, 'rulesOfOriginVerified', 'Rules of Origin')}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-[#475569] max-w-[230px]">
                      {tr.quotaLimitMt ? `Quota ${tr.quotaLimitMt.toLocaleString()} MT · ` : ''}
                      {tr.specificOrSeasonalDutyNote}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </MarketModuleShell>
  );
}
