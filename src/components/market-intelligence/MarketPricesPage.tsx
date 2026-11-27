import { AlertTriangle, DollarSign, PlusCircle } from 'lucide-react';
import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getTranslations } from '../../i18n';
import {
  calculateNormalizedPriceUsdPerKg,
  MarketIntelligenceState,
} from '../../services/marketIntelligenceService';
import { Locale } from '../../types/domain';
import { MarketPriceObservation, MarketPriceType } from '../../types/marketIntelligence';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/input';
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

interface MarketPricesPageProps {
  locale: Locale;
  state: MarketIntelligenceState;
  onNavigate: (moduleId: ModuleId) => void;
  onAddPriceObservation: (obs: MarketPriceObservation) => void;
}

const ALL_PRICE_TYPES: MarketPriceType[] = [
  'farm_gate',
  'supplier_price',
  'packing_house_price',
  'wholesale_market',
  'import_price',
  'distributor_price',
  'retail_price',
  'freight_cost',
  'indicative_export',
];

export function MarketPricesPage({
  locale,
  state,
  onNavigate,
  onAddPriceObservation,
}: MarketPricesPageProps) {
  const t = getTranslations(locale);
  const [priceTypeFilter, setPriceTypeFilter] = useState<string>('all');
  const [countryFilter, setCountryFilter] = useState<string>('all');
  const [showAdd, setShowAdd] = useState(false);

  const [newCountryId, setNewCountryId] = useState<string>('cty-nl');
  const [newProductName, setNewProductName] = useState<string>('Fresh Oranges');
  const [newVariety, setNewVariety] = useState<string>('Valencia');
  const [newPriceType, setNewPriceType] = useState<MarketPriceType>('wholesale_market');
  const [newNativeAmount, setNewNativeAmount] = useState<string>('14.20');
  const [newCurrency, setNewCurrency] = useState<string>('EUR');
  const [newWeightKg, setNewWeightKg] = useState<string>('15');
  const [newFxToUsd, setNewFxToUsd] = useState<string>('1.08');
  const [newIncoterm, setNewIncoterm] = useState<string>('Wholesale Spot');

  const filtered = state.prices.filter((p) => {
    if (priceTypeFilter !== 'all' && p.priceType !== priceTypeFilter) return false;
    if (countryFilter !== 'all' && p.countryId !== countryFilter) return false;
    return true;
  });

  // Value-chain normalization comparison chart for Fresh Oranges
  const ladderData = state.prices
    .filter((p) => p.productName === 'Fresh Oranges')
    .map((p) => ({
      stage: t.marketIntel.priceTypes[p.priceType],
      usdPerKg: p.normalizedUsdPerKg,
    }));

  const handleAdd = () => {
    const nativeAmount = Number(newNativeAmount) || 0;
    const packageWeightKg = Number(newWeightKg) || 1;
    const fxRateToUsd = Number(newFxToUsd) || 1;
    const normalizedUsdPerKg = calculateNormalizedPriceUsdPerKg({
      nativeAmount,
      fxRateToUsd,
      packageWeightKg,
    });
    onAddPriceObservation({
      id: `prc-${Date.now()}`,
      countryId: newCountryId,
      productId: newProductName === 'Fresh Oranges' ? 'prod-orange' : 'prod-custom',
      productName: newProductName,
      variety: newVariety,
      gradeAndSize: 'Class I · Standard',
      priceType: newPriceType,
      nativeAmount,
      nativeCurrency: newCurrency,
      nativeUnitLabel: `${packageWeightKg} kg unit`,
      packageWeightKg,
      fxRateToUsd,
      normalizedUsdPerKg,
      incoterm: newIncoterm,
      packagingMatchWarning: null,
      observedDate: new Date().toISOString().slice(0, 10),
      sourceName: 'Manual Analyst Price Log',
      provenance: 'published_market_price',
    });
    setShowAdd(false);
  };

  return (
    <MarketModuleShell
      locale={locale}
      activeSubId="mi_prices"
      title={t.modules.mi_prices.title}
      subtitle={t.modules.mi_prices.shortDesc}
      originName={state.settings.defaultExportOriginName}
      onNavigate={onNavigate}
      actions={
        <Button variant="default" size="sm" onClick={() => setShowAdd((v) => !v)}>
          <PlusCircle className="h-3.5 w-3.5" />
          <span>{locale === 'ar' ? 'تسجيل ملاحظة سعر' : 'Record Price Observation'}</span>
        </Button>
      }
    >
      {showAdd && (
        <Card>
          <CardHeader className="py-3">
            <CardTitle>Add Price Observation (Auto-Normalized to USD/kg)</CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            <Select value={newCountryId} onChange={(e) => setNewCountryId(e.target.value)}>
              {state.countries.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Input
              value={newProductName}
              onChange={(e) => setNewProductName(e.target.value)}
              placeholder="Product"
            />
            <Input
              value={newVariety}
              onChange={(e) => setNewVariety(e.target.value)}
              placeholder="Variety"
            />
            <Select
              value={newPriceType}
              onChange={(e) => setNewPriceType(e.target.value as MarketPriceType)}
            >
              {ALL_PRICE_TYPES.map((pt) => (
                <option key={pt} value={pt}>
                  {t.marketIntel.priceTypes[pt]}
                </option>
              ))}
            </Select>
            <div className="flex gap-1.5">
              <Input
                value={newNativeAmount}
                onChange={(e) => setNewNativeAmount(e.target.value)}
                placeholder="Amount"
              />
              <Input
                value={newCurrency}
                onChange={(e) => setNewCurrency(e.target.value)}
                placeholder="CCY"
                className="w-20"
              />
            </div>
            <div className="flex gap-1.5">
              <Input
                value={newWeightKg}
                onChange={(e) => setNewWeightKg(e.target.value)}
                placeholder="Kg/Unit"
              />
              <Input
                value={newFxToUsd}
                onChange={(e) => setNewFxToUsd(e.target.value)}
                placeholder="FX->USD"
              />
            </div>
            <div className="sm:col-span-3 lg:col-span-6 flex items-center justify-between gap-2">
              <Input
                value={newIncoterm}
                onChange={(e) => setNewIncoterm(e.target.value)}
                placeholder="Incoterm (e.g. FOB Alexandria, CIF Rotterdam)"
                className="max-w-xs"
              />
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setShowAdd(false)}>
                  <span>{t.common.cancel}</span>
                </Button>
                <Button variant="default" size="sm" onClick={handleAdd}>
                  <span>{t.common.save}</span>
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Price Normalization Ladder Chart + Indicative Spreads */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="py-3.5">
            <CardTitle className="flex items-center gap-2">
              <DollarSign className="h-4 w-4 text-[#0D9488]" />
              <span>
                {locale === 'ar'
                  ? 'سلم مقارنة أسعار سلسلة القيمة الموحد (دولار/كجم - برتقال طازج)'
                  : 'Normalized Value-Chain Price Ladder (USD/kg · Fresh Oranges)'}
              </span>
            </CardTitle>
            <CardDescription>
              {locale === 'ar'
                ? 'توحيد العملات والأوزان مع تنبيه عدم تساوي شروط التسليم (Incoterms).'
                : 'Normalizes native pack units & currencies while keeping Incoterm & packaging caveats explicit.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 pt-2">
            <div className="h-[240px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ladderData} margin={{ top: 8, right: 12, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                  <XAxis dataKey="stage" tick={{ fontSize: 10, fill: '#475569' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#475569' }} />
                  <Tooltip />
                  <Bar dataKey="usdPerKg" name="USD / kg" fill="#0D9488" radius={[3, 3, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="py-3.5">
            <CardTitle>
              {locale === 'ar' ? 'مقارنات الهوامش الاسترشادية' : 'Indicative Export-to-Wholesale Spreads'}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 space-y-3 text-xs">
            {state.priceComparisons.map((pc) => {
              const dest = state.countries.find((c) => c.id === pc.countryId);
              return (
                <div key={pc.id} className="rounded border border-[#E2E8F0] p-3 space-y-1">
                  <div className="flex items-center justify-between font-semibold text-[#0F172A]">
                    <span>{locale === 'ar' ? dest?.arabicName : dest?.name}</span>
                    <span className="tabular-nums text-[#065F46]">
                      Spread: ${pc.indicativeGrossSpreadUsdKg?.toFixed(2) ?? '0.00'}/kg
                    </span>
                  </div>
                  <div className="text-[#475569] tabular-nums">
                    FOB ${pc.baseOriginExportFobUsdKg?.toFixed(2)} + Freight $
                    {pc.estimatedFreightUsdKg?.toFixed(2)} vs Wholesale $
                    {pc.targetWholesaleUsdKg?.toFixed(2)}
                  </div>
                  <div className="text-[11px] text-[#B45309]">{pc.comparabilityWarning}</div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* Filters & 9-Tier Price Observations Table */}
      <Card>
        <CardHeader className="py-3.5 flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>All 9 Market Price Tiers (Native & Normalized USD/kg)</CardTitle>
          <div className="flex flex-wrap gap-2">
            <Select value={priceTypeFilter} onChange={(e) => setPriceTypeFilter(e.target.value)}>
              <option value="all">All 9 Price Types</option>
              {ALL_PRICE_TYPES.map((pt) => (
                <option key={pt} value={pt}>
                  {t.marketIntel.priceTypes[pt]}
                </option>
              ))}
            </Select>
            <Select value={countryFilter} onChange={(e) => setCountryFilter(e.target.value)}>
              <option value="all">All Markets & Origins</option>
              {state.countries.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Market / Origin</TableHead>
                <TableHead>Product / Variety</TableHead>
                <TableHead>Price Tier (1–9)</TableHead>
                <TableHead>Native Price & Unit</TableHead>
                <TableHead>Normalized USD/kg</TableHead>
                <TableHead>Incoterm & Warning</TableHead>
                <TableHead>Provenance</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((pr) => {
                const c = state.countries.find((ct) => ct.id === pr.countryId);
                return (
                  <TableRow key={pr.id}>
                    <TableCell className="font-medium">
                      {locale === 'ar' ? c?.arabicName : c?.name}
                    </TableCell>
                    <TableCell className="text-xs">
                      {pr.productName} · {pr.variety}
                      <div className="text-[11px] text-[#64748B]">{pr.gradeAndSize}</div>
                    </TableCell>
                    <TableCell className="text-xs font-medium">
                      {t.marketIntel.priceTypes[pr.priceType]}
                    </TableCell>
                    <TableCell className="tabular-nums text-xs">
                      {pr.nativeAmount} {pr.nativeCurrency} / {pr.nativeUnitLabel}
                    </TableCell>
                    <TableCell className="tabular-nums font-semibold text-[#0F2942]">
                      ${pr.normalizedUsdPerKg.toFixed(2)} / kg
                    </TableCell>
                    <TableCell className="text-xs">
                      <span className="font-medium text-[#0F172A]">{pr.incoterm}</span>
                      {pr.packagingMatchWarning && (
                        <div className="mt-0.5 flex items-start gap-1 text-[11px] text-[#B45309]">
                          <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" />
                          <span>{pr.packagingMatchWarning}</span>
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <MarketProvenanceTag provenance={pr.provenance} locale={locale} />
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
