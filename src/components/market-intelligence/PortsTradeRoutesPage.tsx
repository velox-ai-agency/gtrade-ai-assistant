import { Info, Ship } from 'lucide-react';
import { useState } from 'react';
import { getTranslations } from '../../i18n';
import { MarketIntelligenceState } from '../../services/marketIntelligenceService';
import { Locale } from '../../types/domain';
import { PortType } from '../../types/marketIntelligence';
import { ModuleId } from '../../types/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Select } from '../ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table';
import { MarketModuleShell, MarketProvenanceTag } from './MarketModuleShell';

interface PortsTradeRoutesPageProps {
  locale: Locale;
  state: MarketIntelligenceState;
  onNavigate: (moduleId: ModuleId) => void;
}

export function PortsTradeRoutesPage({
  locale,
  state,
  onNavigate,
}: PortsTradeRoutesPageProps) {
  const t = getTranslations(locale);
  const [portTypeFilter, setPortTypeFilter] = useState<'all' | PortType>('all');

  const filteredPorts = state.ports.filter(
    (p) => portTypeFilter === 'all' || p.portType === portTypeFilter
  );

  return (
    <MarketModuleShell
      locale={locale}
      activeSubId="mi_ports_routes"
      title={t.modules.mi_ports_routes.title}
      subtitle={t.modules.mi_ports_routes.shortDesc}
      originName={state.settings.defaultExportOriginName}
      onNavigate={onNavigate}
    >
      {/* Ports Directory */}
      <Card>
        <CardHeader className="py-3.5 flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Ship className="h-4 w-4 text-[#0D9488]" />
              <span>Ports, Airports, Inland Terminals & Border Crossings</span>
            </CardTitle>
            <CardDescription>
              Standardized UN/LOCODE registry with reefer plug capacity and phytosanitary inspection readiness.
            </CardDescription>
          </div>
          <Select
            value={portTypeFilter}
            onChange={(e) => setPortTypeFilter(e.target.value as 'all' | PortType)}
          >
            <option value="all">All Port Types</option>
            <option value="seaport">Seaports</option>
            <option value="airport">Airports</option>
            <option value="inland_terminal">Inland Terminals</option>
            <option value="border_crossing">Border Crossings</option>
          </Select>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Port / Terminal Name</TableHead>
                <TableHead>Country</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>UN/LOCODE</TableHead>
                <TableHead>Reefer Plugs</TableHead>
                <TableHead>Phyto BCP</TableHead>
                <TableHead>Cold-Chain Role</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredPorts.map((prt) => {
                const c = state.countries.find((ct) => ct.id === prt.countryId);
                return (
                  <TableRow key={prt.id}>
                    <TableCell className="font-semibold text-[#0F172A]">
                      {locale === 'ar' ? prt.arabicName : prt.name}
                    </TableCell>
                    <TableCell className="text-xs">
                      {locale === 'ar' ? c?.arabicName : c?.name}
                    </TableCell>
                    <TableCell className="text-xs">
                      {t.marketIntel.portTypes[prt.portType]}
                    </TableCell>
                    <TableCell className="font-mono text-xs font-semibold text-[#0F2942]">
                      {prt.unLocode}
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {prt.reeferPlugsCount !== null
                        ? prt.reeferPlugsCount.toLocaleString()
                        : t.marketIntel.notReported}
                    </TableCell>
                    <TableCell className="text-xs">
                      {prt.customsPhytoInspectionFacility ? 'Yes' : 'No'}
                    </TableCell>
                    <TableCell className="text-xs text-[#475569]">
                      {prt.coldStorageCapacityNote}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Trade Routes & Indicative Freight Cost Disclaimer */}
      <Card>
        <CardHeader className="py-3.5">
          <CardTitle>Active Export Corridors & Indicative Freight Benchmarks</CardTitle>
          <CardDescription className="flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5 text-[#0D9488]" />
            <span>
              Freight rates displayed below are indicative market planning estimates only — obtain a binding carrier/forwarder booking confirmation before issuing CIF quotations.
            </span>
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Origin Port</TableHead>
                <TableHead>Destination Port</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead>Transit Days</TableHead>
                <TableHead>Frequency & Carriers</TableHead>
                <TableHead>Indicative Freight</TableHead>
                <TableHead>Provenance</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.tradeRoutes.map((rt) => (
                <TableRow key={rt.id}>
                  <TableCell className="font-medium text-xs">{rt.originPortName}</TableCell>
                  <TableCell className="font-medium text-xs">{rt.destinationPortName}</TableCell>
                  <TableCell className="text-xs">{rt.mode.replace(/_/g, ' ')}</TableCell>
                  <TableCell className="tabular-nums text-xs font-semibold">
                    {rt.transitDaysMin}–{rt.transitDaysMax} days
                  </TableCell>
                  <TableCell className="text-xs text-[#475569]">
                    {rt.sailingFrequency} · {rt.carrierExamples}
                  </TableCell>
                  <TableCell className="tabular-nums text-xs font-semibold text-[#0F2942]">
                    {rt.indicativeFreightUsdPerContainerOrKg}
                  </TableCell>
                  <TableCell>
                    <MarketProvenanceTag provenance={rt.freightProvenance} locale={locale} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </MarketModuleShell>
  );
}
