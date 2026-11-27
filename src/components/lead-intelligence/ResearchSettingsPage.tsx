import { PlusCircle, ToggleRight, Unplug } from 'lucide-react';
import { useState } from 'react';
import { getTranslations } from '../../i18n';
import { LeadIntelligenceState } from '../../services/leadIntelligenceService';
import { Locale } from '../../types/domain';
import {
  DuplicateMatchingRuleConfig,
  ProductCatalogEntry,
} from '../../types/leadIntelligence';
import { ModuleId } from '../../types/navigation';
import { Button } from '../ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../ui/card';
import { Input } from '../ui/input';
import { LeadModuleShell } from './LeadModuleShell';

interface ResearchSettingsPageProps {
  locale: Locale;
  state: LeadIntelligenceState;
  onNavigate: (moduleId: ModuleId) => void;
  onAddCatalogProduct: (entry: ProductCatalogEntry) => void;
  onToggleCatalogProduct: (productId: string) => void;
  onUpdateDuplicateRules: (rules: DuplicateMatchingRuleConfig) => void;
}

export function ResearchSettingsPage({
  locale,
  state,
  onNavigate,
  onAddCatalogProduct,
  onToggleCatalogProduct,
  onUpdateDuplicateRules,
}: ResearchSettingsPageProps) {
  const t = getTranslations(locale);
  const [prodName, setProdName] = useState('');
  const [varietiesText, setVarietiesText] = useState('');
  const [hsPrefix, setHsPrefix] = useState('0805.90');

  const handleAddProduct = () => {
    if (!prodName.trim()) return;
    onAddCatalogProduct({
      id: `prod-${Date.now()}`,
      name: prodName.trim(),
      varieties: varietiesText
        .split(',')
        .map((v) => v.trim())
        .filter(Boolean),
      hsPrefix: hsPrefix.trim() || '0800.00',
      active: true,
    });
    setProdName('');
    setVarietiesText('');
  };

  const rules = state.settings.duplicateRules;

  const externalApis = [
    {
      name: 'Official Corporate Registries (KvK / Companies House / Handelsregister / Saudi CR)',
      connected: state.settings.externalConnectors.corporateRegistryApi,
    },
    {
      name: 'International Customs & Bill-of-Lading Trade Database',
      connected: state.settings.externalConnectors.customsTradeDb,
    },
    {
      name: 'EU / OFAC / UN Sanctions & Watchlist API',
      connected: state.settings.externalConnectors.sanctionsWatchlistApi,
    },
    {
      name: 'Live Email MX / SMTP Reachability Verifier & Outbound Mailer',
      connected: state.settings.externalConnectors.emailVerificationApi,
    },
    {
      name: 'Live Hermes Buyer Intelligence LLM Orchestrator',
      connected: state.settings.externalConnectors.liveHermesAgent,
    },
  ];

  return (
    <LeadModuleShell
      locale={locale}
      activeSubId="lg_settings"
      title={t.modules.lg_settings.title}
      subtitle={t.modules.lg_settings.shortDesc}
      onNavigate={onNavigate}
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Configurable Product Catalog */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle>
              {locale === 'ar'
                ? 'كتالوج المنتجات الزراعية القابل للتخصيص'
                : 'Configurable Fresh Produce Catalog'}
            </CardTitle>
            <CardDescription>
              {locale === 'ar'
                ? 'أضف منتجات وأصنافاً جديدة لتظهر فوراً في فلاتر اكتشاف المشترين ومطابقة الملاءمة.'
                : 'Not restricted to citrus or baseline produce — new products and varieties propagate immediately into Discover Buyers filters.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="p-4 space-y-4">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-4">
              <Input
                value={prodName}
                onChange={(e) => setProdName(e.target.value)}
                placeholder="Product (e.g. Sweet Potatoes)"
              />
              <Input
                value={varietiesText}
                onChange={(e) => setVarietiesText(e.target.value)}
                placeholder="Varieties (Beauregard, Bellevue)"
                className="sm:col-span-2"
              />
              <div className="flex gap-2">
                <Input
                  value={hsPrefix}
                  onChange={(e) => setHsPrefix(e.target.value)}
                  placeholder="HS Prefix"
                />
                <Button variant="secondary" size="sm" onClick={handleAddProduct}>
                  <PlusCircle className="h-3.5 w-3.5" />
                </Button>
              </div>
            </div>

            <div className="divide-y divide-[#E2E8F0] rounded border border-[#E2E8F0]">
              {state.settings.productCatalog.map((entry) => (
                <div
                  key={entry.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <span className="font-semibold text-[#0F172A]">{entry.name}</span>{' '}
                    <span className="font-mono text-[11px] text-[#64748B]">
                      (HS {entry.hsPrefix})
                    </span>
                    <div className="text-[11px] text-[#64748B]">
                      Varieties: {entry.varieties.join(', ') || 'Standard'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleCatalogProduct(entry.id)}
                    className="inline-flex items-center gap-1 rounded border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-medium text-[#334155] hover:bg-[#F8FAFC]"
                  >
                    <ToggleRight
                      className={`h-3.5 w-3.5 ${entry.active ? 'text-[#0D9488]' : 'text-[#94A3B8]'}`}
                    />
                    <span>{entry.active ? 'Active' : 'Inactive'}</span>
                  </button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        {/* Duplicate Rules & Connector Status */}
        <div className="space-y-4 lg:col-span-5">
          <Card>
            <CardHeader>
              <CardTitle>
                {locale === 'ar'
                  ? 'قواعد كشف التكرار والسياسات'
                  : 'Duplicate Matching Rules & Risk Gates'}
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 space-y-2.5 text-xs">
              <label className="flex items-center justify-between rounded border border-[#E2E8F0] px-3 py-2 cursor-pointer">
                <span>Match Normalized Legal Company Name</span>
                <input
                  type="checkbox"
                  checked={rules.matchLegalName}
                  onChange={(e) =>
                    onUpdateDuplicateRules({
                      ...rules,
                      matchLegalName: e.target.checked,
                    })
                  }
                />
              </label>
              <label className="flex items-center justify-between rounded border border-[#E2E8F0] px-3 py-2 cursor-pointer">
                <span>Match Corporate Registration Number</span>
                <input
                  type="checkbox"
                  checked={rules.matchRegistrationNumber}
                  onChange={(e) =>
                    onUpdateDuplicateRules({
                      ...rules,
                      matchRegistrationNumber: e.target.checked,
                    })
                  }
                />
              </label>
              <label className="flex items-center justify-between rounded border border-[#E2E8F0] px-3 py-2 cursor-pointer">
                <span>Match Corporate Website Domain</span>
                <input
                  type="checkbox"
                  checked={rules.matchWebsiteDomain}
                  onChange={(e) =>
                    onUpdateDuplicateRules({
                      ...rules,
                      matchWebsiteDomain: e.target.checked,
                    })
                  }
                />
              </label>
              <label className="flex items-center justify-between rounded border border-[#E2E8F0] px-3 py-2 cursor-pointer">
                <span>Require Same Registration Country for Name Match</span>
                <input
                  type="checkbox"
                  checked={rules.requireSameCountryForNameMatch}
                  onChange={(e) =>
                    onUpdateDuplicateRules({
                      ...rules,
                      requireSameCountryForNameMatch: e.target.checked,
                    })
                  }
                />
              </label>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                {locale === 'ar'
                  ? 'حالة الربط مع المصادر الخارجية'
                  : 'External Integrations Status (Honest Readiness)'}
              </CardTitle>
              <CardDescription>
                {locale === 'ar'
                  ? 'يجب تفعيل هذه الموصلات في البنية الخلفية للعمل بالبيانات الحية.'
                  : 'Required for live automated verification beyond demonstration data.'}
              </CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-[#E2E8F0] p-0">
              {externalApis.map((api) => (
                <div
                  key={api.name}
                  className="flex items-center justify-between gap-2 px-4 py-2.5 text-xs"
                >
                  <span className="text-[#334155]">{api.name}</span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#B45309] shrink-0">
                    <Unplug className="h-3 w-3" />
                    <span>Disconnected</span>
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </LeadModuleShell>
  );
}
