import { AlertTriangle, ArrowUpRight, Download, PlusCircle, Search } from 'lucide-react';
import { useState } from 'react';
import { getTranslations } from '../../i18n';
import {
  buildMarketCsv,
  MarketIntelligenceState,
} from '../../services/marketIntelligenceService';
import { Locale } from '../../types/domain';
import { Country, OpportunityAttractivenessTier } from '../../types/marketIntelligence';
import { ModuleId } from '../../types/navigation';
import { Product } from '../../types/productCatalog';
import { Button } from '../ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/input';
import { Select } from '../ui/select';
import { EmptyState } from '../ui/states';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '../ui/table';
import { AttractivenessTierTag, MarketModuleShell } from './MarketModuleShell';

interface CountriesDirectoryPageProps {
  locale: Locale;
  state: MarketIntelligenceState;
  catalogProducts: Product[];
  onNavigate: (moduleId: ModuleId) => void;
  onOpenCountryProfile: (countryId: string) => void;
  onAddCountry: (country: Country) => void;
}

export function CountriesDirectoryPage({
  locale,
  state,
  catalogProducts,
  onNavigate,
  onOpenCountryProfile,
  onAddCountry,
}: CountriesDirectoryPageProps) {
  const t = getTranslations(locale);
  const [search, setSearch] = useState('');
  const [continentFilter, setContinentFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [demandFilter, setDemandFilter] = useState('all');
  const [tierFilter, setTierFilter] = useState('all');
  const [productFilter, setProductFilter] = useState('all');
  const [showAdd, setShowAdd] = useState(false);

  const [newName, setNewName] = useState('');
  const [newArabicName, setNewArabicName] = useState('');
  const [newIso2, setNewIso2] = useState('PL');
  const [newContinent, setNewContinent] = useState('Europe');
  const [newRegion, setNewRegion] = useState('Central Europe');
  const [newCurrency, setNewCurrency] = useState('PLN');
  const [newRole, setNewRole] = useState<Country['role']>('target_market');

  const continents = Array.from(new Set(state.countries.map((c) => c.continent)));

  const filtered = state.countries.filter((c) => {
    const q = search.trim().toLowerCase();
    if (
      q &&
      !c.name.toLowerCase().includes(q) &&
      !c.arabicName.toLowerCase().includes(q) &&
      !c.isoCode2.toLowerCase().includes(q) &&
      !c.currencyCode.toLowerCase().includes(q)
    ) {
      return false;
    }
    if (continentFilter !== 'all' && c.continent !== continentFilter) return false;
    if (roleFilter !== 'all' && c.role !== roleFilter) return false;
    if (demandFilter !== 'all' && c.importDemandLevel !== demandFilter) return false;
    if (tierFilter !== 'all' && c.attractivenessTier !== tierFilter) return false;
    if (productFilter !== 'all' && !c.keyProductIds.includes(productFilter)) return false;
    return true;
  });

  const handleExportCsv = () => {
    const csv = buildMarketCsv(state);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'smart-ai-trader-markets.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCreate = () => {
    if (!newName.trim()) return;
    const code2 = newIso2.trim().toUpperCase().slice(0, 2) || 'XX';
    onAddCountry({
      id: `cty-${code2.toLowerCase()}-${Date.now()}`,
      isoCode2: code2,
      isoCode3: `${code2}X`,
      name: newName.trim(),
      arabicName: newArabicName.trim() || newName.trim(),
      continent: newContinent,
      subRegion: newRegion,
      currencyCode: newCurrency.trim().toUpperCase() || 'USD',
      officialLanguages: ['English'],
      role: newRole,
      monitored: true,
      importDemandLevel: 'not_evaluated',
      attractivenessTier: 'blocked_incomplete' as OpportunityAttractivenessTier,
      regulatoryReviewAlert: true,
      keyProductIds: [],
      notes: 'Newly registered market awaiting trade, tariff, and regulatory verification.',
      lastUpdated: new Date().toISOString().slice(0, 10),
    });
    setNewName('');
    setNewArabicName('');
    setShowAdd(false);
  };

  return (
    <MarketModuleShell
      locale={locale}
      activeSubId="mi_countries"
      title={t.modules.mi_countries.title}
      subtitle={t.modules.mi_countries.shortDesc}
      originName={state.settings.defaultExportOriginName}
      onNavigate={onNavigate}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="h-3.5 w-3.5" />
            <span>{locale === 'ar' ? 'تصدير CSV' : 'Export CSV'}</span>
          </Button>
          <Button variant="default" size="sm" onClick={() => setShowAdd((v) => !v)}>
            <PlusCircle className="h-3.5 w-3.5" />
            <span>{locale === 'ar' ? 'إضافة دولة / سوق' : 'Add Country / Market'}</span>
          </Button>
        </div>
      }
    >
      {showAdd && (
        <Card>
          <CardHeader className="py-3">
            <CardTitle>
              {locale === 'ar' ? 'تسجيل دولة أو سوق جديد' : 'Register New Country / Export Market'}
            </CardTitle>
          </CardHeader>
          <CardContent className="p-4 pt-0 grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            <Input
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Country Name (e.g. Poland)"
            />
            <Input
              value={newArabicName}
              onChange={(e) => setNewArabicName(e.target.value)}
              placeholder="الاسم بالعربية (مثال: بولندا)"
            />
            <Input
              value={newIso2}
              onChange={(e) => setNewIso2(e.target.value)}
              placeholder="ISO2 (PL)"
            />
            <Input
              value={newContinent}
              onChange={(e) => setNewContinent(e.target.value)}
              placeholder="Continent"
            />
            <Input
              value={newRegion}
              onChange={(e) => setNewRegion(e.target.value)}
              placeholder="Sub-Region"
            />
            <div className="flex gap-2">
              <Input
                value={newCurrency}
                onChange={(e) => setNewCurrency(e.target.value)}
                placeholder="Currency"
                className="w-24"
              />
              <Select
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as Country['role'])}
                className="flex-1"
              >
                <option value="target_market">Target Market</option>
                <option value="competitor_origin">Competitor Origin</option>
                <option value="origin_base">Export Origin Base</option>
              </Select>
            </div>
            <div className="sm:col-span-3 lg:col-span-6 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setShowAdd(false)}>
                <span>{t.common.cancel}</span>
              </Button>
              <Button variant="default" size="sm" onClick={handleCreate}>
                <span>{t.common.save}</span>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Multi-Faceted Directory Filters */}
      <Card>
        <CardContent className="p-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative">
            <Search className="pointer-events-none absolute start-2.5 top-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={locale === 'ar' ? 'بحث بالاسم أو العملة...' : 'Country, ISO, currency...'}
              className="ps-8"
            />
          </div>
          <Select value={continentFilter} onChange={(e) => setContinentFilter(e.target.value)}>
            <option value="all">{locale === 'ar' ? 'جميع القارات' : 'All Continents'}</option>
            {continents.map((ct) => (
              <option key={ct} value={ct}>
                {ct}
              </option>
            ))}
          </Select>
          <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
            <option value="all">{locale === 'ar' ? 'جميع الأدوار' : 'All Market Roles'}</option>
            <option value="target_market">Target Export Market</option>
            <option value="competitor_origin">Competitor Supply Origin</option>
            <option value="origin_base">Configured Base Origin</option>
          </Select>
          <Select value={demandFilter} onChange={(e) => setDemandFilter(e.target.value)}>
            <option value="all">{locale === 'ar' ? 'كل مستويات الطلب' : 'All Demand Levels'}</option>
            <option value="high">High Demand</option>
            <option value="medium">Medium Demand</option>
            <option value="low">Low Demand</option>
            <option value="not_evaluated">Not Evaluated</option>
          </Select>
          <Select value={tierFilter} onChange={(e) => setTierFilter(e.target.value)}>
            <option value="all">{locale === 'ar' ? 'كل مستويات الجاذبية' : 'All Attractiveness'}</option>
            <option value="tier_a">Tier A</option>
            <option value="tier_b">Tier B</option>
            <option value="tier_c">Tier C</option>
            <option value="blocked_incomplete">Held (Incomplete Data)</option>
          </Select>
          <Select value={productFilter} onChange={(e) => setProductFilter(e.target.value)}>
            <option value="all">{locale === 'ar' ? 'كل المنتجات' : 'All Products'}</option>
            {catalogProducts.map((p) => (
              <option key={p.id} value={p.id}>
                {locale === 'ar' ? p.arabicName : p.name}
              </option>
            ))}
          </Select>
        </CardContent>
      </Card>

      {/* Countries Table */}
      <Card>
        <CardContent className="p-0">
          {filtered.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title={locale === 'ar' ? 'لا توجد دول مطابقة' : 'No matching countries or markets'}
                description={
                  locale === 'ar'
                    ? 'جرّب تعديل معايير البحث أو التصفية.'
                    : 'Try clearing one or more filters to inspect tracked markets.'
                }
              />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{locale === 'ar' ? 'الدولة / الرمز' : 'Country & ISO'}</TableHead>
                  <TableHead>{locale === 'ar' ? 'الإقليم والعملة' : 'Region & Currency'}</TableHead>
                  <TableHead>{locale === 'ar' ? 'الدور' : 'Market Role'}</TableHead>
                  <TableHead>{locale === 'ar' ? 'الطلب الاستيرادي' : 'Import Demand'}</TableHead>
                  <TableHead>{locale === 'ar' ? 'الجاذبية' : 'Attractiveness'}</TableHead>
                  <TableHead>{locale === 'ar' ? 'تنبيه تنظيمي' : 'Reg Alert'}</TableHead>
                  <TableHead className="text-end">{locale === 'ar' ? 'الملف' : 'Profile'}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((country) => (
                  <TableRow key={country.id}>
                    <TableCell>
                      <button
                        type="button"
                        onClick={() => onOpenCountryProfile(country.id)}
                        className="font-semibold text-[#0F2942] hover:underline text-start"
                      >
                        {locale === 'ar' ? country.arabicName : country.name}
                      </button>
                      <div className="text-[11px] text-[#64748B] font-mono">
                        {country.isoCode2} / {country.isoCode3}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="text-xs text-[#0F172A]">{country.subRegion}</div>
                      <div className="text-[11px] text-[#64748B]">
                        {country.continent} · {country.currencyCode}
                      </div>
                    </TableCell>
                    <TableCell className="text-xs text-[#334155]">
                      {country.role === 'target_market'
                        ? locale === 'ar'
                          ? 'سوق مستهدف'
                          : 'Target Market'
                        : country.role === 'competitor_origin'
                          ? locale === 'ar'
                            ? 'منشأ منافس'
                            : 'Competitor Origin'
                          : locale === 'ar'
                            ? 'بلد المنشأ الأساسي'
                            : 'Base Export Origin'}
                    </TableCell>
                    <TableCell className="text-xs font-medium text-[#0F172A]">
                      {country.importDemandLevel === 'not_evaluated'
                        ? t.marketIntel.notReported
                        : country.importDemandLevel.toUpperCase()}
                    </TableCell>
                    <TableCell>
                      <AttractivenessTierTag tier={country.attractivenessTier} locale={locale} />
                    </TableCell>
                    <TableCell>
                      {country.regulatoryReviewAlert ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#B45309]">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>{locale === 'ar' ? 'تحتاج مراجعة' : 'Review Due'}</span>
                        </span>
                      ) : (
                        <span className="text-[11px] text-[#065F46]">
                          {locale === 'ar' ? 'محدثة' : 'Current'}
                        </span>
                      )}
                    </TableCell>
                    <TableCell className="text-end">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => onOpenCountryProfile(country.id)}
                      >
                        <span>{locale === 'ar' ? 'ملف ١٢ تبويباً' : '12-Tab Profile'}</span>
                        <ArrowUpRight className="h-3.5 w-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </MarketModuleShell>
  );
}
