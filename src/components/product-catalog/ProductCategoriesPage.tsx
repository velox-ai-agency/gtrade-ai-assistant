import { FolderTree, Plus, X } from 'lucide-react';
import * as React from 'react';
import { useState } from 'react';
import { getTranslations } from '../../i18n';
import { getActiveCompanyId } from '../../services/companyContext';
import { ProductCatalogState } from '../../services/productCatalogService';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { ProductCategory, SizingMeasurementMethod } from '../../types/productCatalog';
import { ProductModuleShell, ProductStatusLabel } from './ProductModuleShell';

interface ProductCategoriesPageProps {
  locale: Locale;
  state: ProductCatalogState;
  onNavigate: (id: ModuleId) => void;
  onAddCategory: (cat: ProductCategory) => void;
}

export function ProductCategoriesPage({
  locale,
  state,
  onNavigate,
  onAddCategory,
}: ProductCategoriesPageProps) {
  const t = getTranslations(locale);
  const [modalOpen, setModalOpen] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [parentCategoryId, setParentCategoryId] = useState<string>('');
  const [defaultGradingMethod, setDefaultGradingMethod] = useState('UNECE Class I / Class II');
  const [defaultSizingMethod, setDefaultSizingMethod] =
    useState<SizingMeasurementMethod>('count_per_carton');
  const [attributeKeysText, setAttributeKeysText] = useState('brix_min, skin_color, packing_grade');
  const [description, setDescription] = useState('');

  const catMap = new Map(state.categories.map((c) => [c.id, c]));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const now = new Date().toISOString().slice(0, 10);
    onAddCategory({
      id: `cat-${Date.now()}`,
      tenantId: 'ten-001',
      erpCompanyId: getActiveCompanyId(),
      code: code.trim() || `CAT-${String(state.categories.length + 1).padStart(2, '0')}`,
      name: name.trim(),
      nameAr: nameAr.trim() || name.trim(),
      parentCategoryId: parentCategoryId || null,
      defaultGradingMethod,
      defaultSizingMethod,
      configurableAttributeKeys: attributeKeysText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      description: description.trim() || 'Company-configured produce category.',
      status: 'active',
      createdAt: now,
      updatedAt: now,
    });
    setModalOpen(false);
    setCode('');
    setName('');
    setNameAr('');
    setDescription('');
  };

  return (
    <ProductModuleShell
      locale={locale}
      activeSubId="pc_categories"
      title={t.modules.pc_categories.title}
      subtitle={t.modules.pc_categories.shortDesc}
      onNavigate={onNavigate}
      actions={
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2942] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#153657] whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{locale === 'ar' ? 'إضافة فئة جديدة' : 'Add Category'}</span>
        </button>
      }
    >
      <div className="overflow-x-auto rounded-md border border-[#E2E8F0] bg-white">
        <table className="w-full text-start text-xs">
          <thead>
            <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#475569]">
              <th className="px-3.5 py-2.5 text-start">Code</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'اسم الفئة' : 'Category Name'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الفئة الأب' : 'Parent Category'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'نظام التدريج الافتراضي' : 'Default Grading'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'طريقة المقاس' : 'Default Sizing'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'السمات القابلة للتخصيص' : 'Configurable Attributes'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'المنتجات' : 'SKUs'}</th>
              <th className="px-3 py-2.5 text-start">{locale === 'ar' ? 'الحالة' : 'Status'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5F9]">
            {state.categories.map((cat) => {
              const parent = cat.parentCategoryId ? catMap.get(cat.parentCategoryId) : null;
              const skuCount = state.products.filter((p) => p.categoryId === cat.id).length;
              return (
                <tr key={cat.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-3.5 py-2.5 font-mono text-[11px] font-semibold text-[#0F2942]">
                    {cat.code}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2 font-semibold text-[#0F172A]">
                      <FolderTree className="h-3.5 w-3.5 text-[#0D9488]" />
                      <span>{locale === 'ar' ? cat.nameAr : cat.name}</span>
                    </div>
                    <div className="text-[11px] text-[#64748B]">{cat.description}</div>
                  </td>
                  <td className="px-3 py-2.5 text-[#475569]">
                    {parent ? (locale === 'ar' ? parent.nameAr : parent.name) : 'Root Category'}
                  </td>
                  <td className="px-3 py-2.5 text-[#334155]">{cat.defaultGradingMethod}</td>
                  <td className="px-3 py-2.5 text-[#334155]">
                    {t.productIntel.sizingMethods[cat.defaultSizingMethod]}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px] text-[#475569]">
                    {cat.configurableAttributeKeys.join(', ')}
                  </td>
                  <td className="px-3 py-2.5 tabular-nums font-semibold">{skuCount}</td>
                  <td className="px-3 py-2.5">
                    <ProductStatusLabel status={cat.status} locale={locale} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-lg rounded-md border border-[#E2E8F0] bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                {locale === 'ar' ? 'إنشاء فئة منتجات زراعية' : 'New Product Category'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-[#64748B]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Code</label>
                  <input
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="HERBS"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Parent Category</label>
                  <select
                    value={parentCategoryId}
                    onChange={(e) => setParentCategoryId(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  >
                    <option value="">Root Category</option>
                    {state.categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Name (EN) *</label>
                  <input
                    required
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Fresh Culinary Herbs"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Name (AR)</label>
                  <input
                    type="text"
                    value={nameAr}
                    onChange={(e) => setNameAr(e.target.value)}
                    placeholder="أعشاب طازجة"
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Default Grading</label>
                  <input
                    type="text"
                    value={defaultGradingMethod}
                    onChange={(e) => setDefaultGradingMethod(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Default Sizing Method</label>
                  <select
                    value={defaultSizingMethod}
                    onChange={(e) =>
                      setDefaultSizingMethod(e.target.value as SizingMeasurementMethod)
                    }
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  >
                    {Object.entries(t.productIntel.sizingMethods).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Configurable Attribute Keys (comma-separated)</label>
                <input
                  type="text"
                  value={attributeKeysText}
                  onChange={(e) => setAttributeKeysText(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-medium mb-1">Description</label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded border border-[#CBD5E1] px-3 py-1.5 text-[#475569]"
                >
                  {t.common.cancel}
                </button>
                <button type="submit" className="rounded bg-[#0F2942] px-4 py-1.5 text-white">
                  {t.common.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </ProductModuleShell>
  );
}
