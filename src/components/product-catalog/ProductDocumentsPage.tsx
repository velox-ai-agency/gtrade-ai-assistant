import { FileText, Plus, X } from 'lucide-react';
import * as React from 'react';
import { useMemo, useState } from 'react';
import { getTranslations } from '../../i18n';
import { formatDateLabel } from '../../lib/utils';
import { ProductCatalogState } from '../../services/productCatalogService';
import { Locale } from '../../types/domain';
import { ModuleId } from '../../types/navigation';
import { ProductDocument } from '../../types/productCatalog';
import {
  ProductModuleShell,
  ProductThumbnail,
  RecordProvenanceTag,
} from './ProductModuleShell';

interface ProductDocumentsPageProps {
  locale: Locale;
  state: ProductCatalogState;
  onNavigate: (id: ModuleId) => void;
  onAddDocument: (doc: ProductDocument) => void;
}

export function ProductDocumentsPage({
  locale,
  state,
  onNavigate,
  onAddDocument,
}: ProductDocumentsPageProps) {
  const t = getTranslations(locale);
  const [modalOpen, setModalOpen] = useState(false);

  const [productId, setProductId] = useState(state.products[0]?.id ?? 'prod-orange');
  const [title, setTitle] = useState('');
  const [documentType, setDocumentType] =
    useState<ProductDocument['documentType']>('spec_sheet');
  const [versionLabel, setVersionLabel] = useState('v1.0');
  const [fileName, setFileName] = useState('');

  const productMap = useMemo(
    () => new Map(state.products.map((p) => [p.id, p])),
    [state.products]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAddDocument({
      id: `pdoc-${Date.now()}`,
      tenantId: 'tenant-nile-delta',
      productId,
      title: title.trim(),
      documentType,
      versionLabel: versionLabel.trim() || 'v1.0',
      fileName: fileName.trim() || 'technical_sheet.pdf',
      uploadedBy: 'QA Documentation Lead',
      uploadedAt: new Date().toISOString().slice(0, 10),
      provenance: 'company_defined',
    });
    setModalOpen(false);
    setTitle('');
    setFileName('');
  };

  return (
    <ProductModuleShell
      locale={locale}
      activeSubId="pc_documents"
      title={t.modules.pc_documents.title}
      subtitle={t.modules.pc_documents.shortDesc}
      onNavigate={onNavigate}
      actions={
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#0F2942] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#153657] whitespace-nowrap shrink-0"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{locale === 'ar' ? 'إضافة مستند فني' : 'Register Document'}</span>
        </button>
      }
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Technical Documents Registry */}
        <div className="lg:col-span-7 overflow-x-auto rounded-md border border-[#E2E8F0] bg-white">
          <div className="px-4 py-3 border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#0F172A]">
            {locale === 'ar' ? 'سجل المستندات وكتيبات المواصفات' : 'Technical Sheets, Manuals & Artwork Registry'}
          </div>
          <table className="w-full text-start text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[11px] font-semibold text-[#475569]">
                <th className="px-3.5 py-2 text-start">{locale === 'ar' ? 'العنوان' : 'Document Title'}</th>
                <th className="px-3 py-2 text-start">{locale === 'ar' ? 'المنتج' : 'Product'}</th>
                <th className="px-3 py-2 text-start">{locale === 'ar' ? 'الإصدار' : 'Version'}</th>
                <th className="px-3 py-2 text-start">{locale === 'ar' ? 'التاريخ' : 'Updated'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {state.documents.map((doc) => (
                <tr key={doc.id} className="hover:bg-[#F8FAFC]">
                  <td className="px-3.5 py-2.5">
                    <div className="flex items-center gap-2 font-semibold text-[#0F172A]">
                      <FileText className="h-3.5 w-3.5 text-[#0D9488]" />
                      <span>{doc.title}</span>
                    </div>
                    <div className="text-[11px] text-[#64748B] flex items-center gap-2 mt-0.5">
                      <span className="font-mono">{doc.fileName}</span>
                      <RecordProvenanceTag provenance={doc.provenance} locale={locale} />
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-[#334155]">
                    {productMap.get(doc.productId)?.name ?? doc.productId}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[11px]">{doc.versionLabel}</td>
                  <td className="px-3 py-2.5 tabular-nums text-[#64748B]">
                    {formatDateLabel(doc.uploadedAt, locale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Visual Product & Packaging Image Library */}
        <div className="lg:col-span-5 rounded-md border border-[#E2E8F0] bg-white p-4 space-y-3">
          <h2 className="font-display text-sm font-semibold text-[#0F172A] border-b border-[#F1F5F9] pb-2">
            {locale === 'ar' ? 'مكتبة الصور المرجعية للمنتجات والتعبئة' : 'Product & Packaging Visual Library'}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {state.images.map((img) => (
              <div key={img.id} className="rounded border border-[#E2E8F0] p-2.5 space-y-1.5">
                <ProductThumbnail src={img.imageUrl} alt={img.title} className="h-28 w-full" />
                <div className="font-semibold text-[#0F172A] truncate">{img.title}</div>
                <div className="text-[11px] text-[#64748B] line-clamp-2">{img.caption}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-md border border-[#E2E8F0] bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
              <h2 className="font-display text-sm font-bold text-[#0F172A]">
                {locale === 'ar' ? 'تسجيل مستند منتج' : 'Register Technical Product Document'}
              </h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1 text-[#64748B]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-4 space-y-3 text-xs">
              <div>
                <label className="block font-medium mb-1">Product</label>
                <select
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                >
                  {state.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Document Title *</label>
                <input
                  required
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="EU Cold-Treatment Export Protocol"
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium mb-1">Document Type</label>
                  <select
                    value={documentType}
                    onChange={(e) =>
                      setDocumentType(e.target.value as ProductDocument['documentType'])
                    }
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5"
                  >
                    <option value="spec_sheet">Spec Sheet</option>
                    <option value="quality_manual">Quality Manual</option>
                    <option value="mrl_protocol">MRL Protocol</option>
                    <option value="packaging_artwork">Packaging Artwork</option>
                    <option value="phytosanitary_guide">Phytosanitary Guide</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium mb-1">Version Label</label>
                  <input
                    type="text"
                    value={versionLabel}
                    onChange={(e) => setVersionLabel(e.target.value)}
                    className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block font-medium mb-1">Reference Filename</label>
                <input
                  type="text"
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  placeholder="eu_cold_protocol_v1.pdf"
                  className="w-full rounded border border-[#CBD5E1] px-2.5 py-1.5 font-mono"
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
