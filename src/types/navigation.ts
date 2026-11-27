export type NavSectionId =
  | 'overview'
  | 'commercial'
  | 'supply_chain'
  | 'export_operations'
  | 'business_management'
  | 'intelligence'
  | 'administration';

export type LeadModuleSubId =
  | 'lg_dashboard'
  | 'lg_discover'
  | 'lg_leads'
  | 'lg_due_diligence'
  | 'lg_reports'
  | 'lg_qualification'
  | 'lg_outreach'
  | 'lg_sources'
  | 'lg_settings'
  | 'lg_buyer_profile';

export type ProductModuleSubId =
  | 'pc_dashboard'
  | 'pc_master'
  | 'pc_categories'
  | 'pc_varieties'
  | 'pc_grades'
  | 'pc_sizes'
  | 'pc_packaging'
  | 'pc_specifications'
  | 'pc_quality_standards'
  | 'pc_certifications'
  | 'pc_market_requirements'
  | 'pc_seasonality'
  | 'pc_documents'
  | 'pc_settings'
  | 'pc_product_detail';

export type MarketModuleSubId =
  | 'mi_dashboard'
  | 'mi_countries'
  | 'mi_opportunities'
  | 'mi_demand'
  | 'mi_trade_stats'
  | 'mi_competitors'
  | 'mi_prices'
  | 'mi_seasonality'
  | 'mi_regulations'
  | 'mi_tariffs'
  | 'mi_ports_routes'
  | 'mi_reports'
  | 'mi_sources'
  | 'mi_settings'
  | 'mi_country_profile';

export type ModuleId =
  | 'executive_dashboard'
  | 'tasks_approvals'
  | 'lead_generation'
  | 'lg_dashboard'
  | 'lg_discover'
  | 'lg_leads'
  | 'lg_due_diligence'
  | 'lg_reports'
  | 'lg_qualification'
  | 'lg_outreach'
  | 'lg_sources'
  | 'lg_settings'
  | 'lg_buyer_profile'
  | 'buyer_due_diligence'
  | 'crm_customers'
  | 'sales_export_orders'
  | 'products_catalog'
  | 'pc_dashboard'
  | 'pc_master'
  | 'pc_categories'
  | 'pc_varieties'
  | 'pc_grades'
  | 'pc_sizes'
  | 'pc_packaging'
  | 'pc_specifications'
  | 'pc_quality_standards'
  | 'pc_certifications'
  | 'pc_market_requirements'
  | 'pc_seasonality'
  | 'pc_documents'
  | 'pc_settings'
  | 'pc_product_detail'
  | 'markets_pricing'
  | 'mi_dashboard'
  | 'mi_countries'
  | 'mi_opportunities'
  | 'mi_demand'
  | 'mi_trade_stats'
  | 'mi_competitors'
  | 'mi_prices'
  | 'mi_seasonality'
  | 'mi_regulations'
  | 'mi_tariffs'
  | 'mi_ports_routes'
  | 'mi_reports'
  | 'mi_sources'
  | 'mi_settings'
  | 'mi_country_profile'
  | 'farms_suppliers'
  | 'procurement_sourcing'
  | 'receiving_qc'
  | 'packing_house_production'
  | 'inventory_warehousing'
  | 'export_documentation'
  | 'shipping_logistics'
  | 'compliance_traceability'
  | 'finance_accounting'
  | 'costing_profitability'
  | 'reports_analytics'
  | 'ai_workforce'
  | 'ai_skills_knowledge'
  | 'automation_workflows'
  | 'company_settings'
  | 'users_permissions'
  | 'system_configuration'
  | 'audit_logs';

export type ModuleImplementationStatus = 'implemented' | 'placeholder';

export interface ModuleDefinition {
  id: ModuleId;
  sectionId: NavSectionId;
  parentModuleId?: ModuleId;
  hiddenInSidebar?: boolean;
  routePath: string;
  iconName: string;
  status: ModuleImplementationStatus;
  requiredPermission: string;
  phaseHint: string;
  plannedEntities: string[];
  erpResponsibilities: string[];
  hermesAgentTouchpoints: string[];
  n8nAutomations: string[];
  supportedFulfillmentModes?: string[];
}

export interface NavSectionDefinition {
  id: NavSectionId;
  order: number;
}
