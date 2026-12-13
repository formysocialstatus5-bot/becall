import {
  DEFAULT_COMPANY,
  DEFAULT_PRODUCT,
  DEFAULT_QUANTITY,
  DEFAULT_SPECIALIST,
  DEFAULT_UNIT_PRICE,
} from './calculations';

export interface OperatorOrderTemplate {
  company: string;
  product: string;
  specialist: string;
  quantity: number;
  unitPrice: number;
  defaultRegion: string;
  defaultDistrict: string;
  defaultCondition: string;
}

const TEMPLATE_STORAGE_PREFIX = 'becall_operator_order_template_v1_';

export function buildTemplateStorageKey(operatorId: string): string {
  const cleanId = (operatorId || 'default').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return `${TEMPLATE_STORAGE_PREFIX}${cleanId}`;
}

export function getDefaultOperatorOrderTemplate(
  defaultSpecialist: string = DEFAULT_SPECIALIST,
): OperatorOrderTemplate {
  return {
    company: DEFAULT_COMPANY,
    product: DEFAULT_PRODUCT,
    specialist: defaultSpecialist.trim() || DEFAULT_SPECIALIST,
    quantity: DEFAULT_QUANTITY,
    unitPrice: DEFAULT_UNIT_PRICE,
    defaultRegion: '',
    defaultDistrict: '',
    defaultCondition: '',
  };
}

export function sanitizeOperatorOrderTemplate(
  raw: Partial<OperatorOrderTemplate> | null | undefined,
  defaultSpecialist: string = DEFAULT_SPECIALIST,
): OperatorOrderTemplate {
  const base = getDefaultOperatorOrderTemplate(defaultSpecialist);
  if (!raw || typeof raw !== 'object') return base;

  const company =
    typeof raw.company === 'string' && raw.company.trim()
      ? raw.company.trim().slice(0, 80)
      : base.company;
  const product =
    typeof raw.product === 'string' && raw.product.trim()
      ? raw.product.trim().slice(0, 120)
      : base.product;
  const specialist =
    typeof raw.specialist === 'string' && raw.specialist.trim()
      ? raw.specialist.trim().slice(0, 120)
      : base.specialist;
  const quantity =
    typeof raw.quantity === 'number' && Number.isInteger(raw.quantity) && raw.quantity >= 1 && raw.quantity <= 1000
      ? raw.quantity
      : base.quantity;
  const unitPrice =
    typeof raw.unitPrice === 'number' && Number.isFinite(raw.unitPrice) && raw.unitPrice > 0 && raw.unitPrice <= 1_000_000_000
      ? Math.round(raw.unitPrice)
      : base.unitPrice;
  const defaultRegion =
    typeof raw.defaultRegion === 'string' ? raw.defaultRegion.trim().slice(0, 80) : '';
  const defaultDistrict =
    typeof raw.defaultDistrict === 'string' ? raw.defaultDistrict.trim().slice(0, 80) : '';
  const defaultCondition =
    typeof raw.defaultCondition === 'string' ? raw.defaultCondition.trim().slice(0, 300) : '';

  return {
    company,
    product,
    specialist,
    quantity,
    unitPrice,
    defaultRegion,
    defaultDistrict,
    defaultCondition,
  };
}

export function hasCustomOperatorTemplate(
  template: OperatorOrderTemplate,
  defaultSpecialist: string = DEFAULT_SPECIALIST,
): boolean {
  const base = getDefaultOperatorOrderTemplate(defaultSpecialist);
  return (
    template.company !== base.company ||
    template.product !== base.product ||
    template.specialist !== base.specialist ||
    template.quantity !== base.quantity ||
    template.unitPrice !== base.unitPrice ||
    template.defaultRegion !== '' ||
    template.defaultDistrict !== '' ||
    template.defaultCondition !== ''
  );
}

export function loadOperatorOrderTemplate(
  operatorId: string,
  defaultSpecialist: string = DEFAULT_SPECIALIST,
): OperatorOrderTemplate {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return getDefaultOperatorOrderTemplate(defaultSpecialist);
    }
    const raw = window.localStorage.getItem(buildTemplateStorageKey(operatorId));
    if (!raw) return getDefaultOperatorOrderTemplate(defaultSpecialist);
    const parsed = JSON.parse(raw) as Partial<OperatorOrderTemplate>;
    return sanitizeOperatorOrderTemplate(parsed, defaultSpecialist);
  } catch {
    return getDefaultOperatorOrderTemplate(defaultSpecialist);
  }
}

export function saveOperatorOrderTemplate(
  operatorId: string,
  template: Partial<OperatorOrderTemplate>,
  defaultSpecialist: string = DEFAULT_SPECIALIST,
): OperatorOrderTemplate {
  const clean = sanitizeOperatorOrderTemplate(template, defaultSpecialist);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(buildTemplateStorageKey(operatorId), JSON.stringify(clean));
    }
  } catch {
    // Ignore storage quota errors
  }
  return clean;
}

export function resetOperatorOrderTemplate(
  operatorId: string,
  defaultSpecialist: string = DEFAULT_SPECIALIST,
): OperatorOrderTemplate {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(buildTemplateStorageKey(operatorId));
    }
  } catch {
    // Ignore storage errors
  }
  return getDefaultOperatorOrderTemplate(defaultSpecialist);
}
