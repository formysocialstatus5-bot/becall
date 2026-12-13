import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Check, RotateCcw, Save, SlidersHorizontal, X } from 'lucide-react';
import type { Order, OrderFormInput } from '../types/becall';
import {
  DEFAULT_COMPANY,
  DEFAULT_PRODUCT,
  DEFAULT_QUANTITY,
  DEFAULT_SPECIALIST,
  DEFAULT_UNIT_PRICE,
  UZBEKISTAN_REGIONS,
  formatDateDDMMYYYY,
  formatOrderTemplate,
  formatUzs,
  parseUzsInput,
  validateOrderInput,
} from '../utils/calculations';
import {
  hasCustomOperatorTemplate,
  loadOperatorOrderTemplate,
  resetOperatorOrderTemplate,
  saveOperatorOrderTemplate,
} from '../utils/operatorTemplate';
import { getDistrictsForRegion, isDistrictInRegion } from '../utils/uzbekistanLocations';

interface OrderFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (input: OrderFormInput) => Promise<void>;
  operatorId?: string;
  defaultSpecialist?: string;
  editingOrder?: Order | null;
  initialMode?: 'order' | 'template';
  onTemplateUpdated?: () => void;
}

export function OrderFormModal({
  isOpen,
  onClose,
  onSubmit,
  operatorId = 'op_1',
  defaultSpecialist = DEFAULT_SPECIALIST,
  editingOrder = null,
  initialMode = 'order',
  onTemplateUpdated,
}: OrderFormModalProps) {
  const [modalTab, setModalTab] = useState<'order' | 'template'>(initialMode);
  const [company, setCompany] = useState(DEFAULT_COMPANY);
  const [product, setProduct] = useState(DEFAULT_PRODUCT);
  const [specialist, setSpecialist] = useState(defaultSpecialist);
  const [clientName, setClientName] = useState('');
  const [phone, setPhone] = useState('');
  const [region, setRegion] = useState('');
  const [district, setDistrict] = useState('');
  const [customDistrictMode, setCustomDistrictMode] = useState(false);
  const [landmark, setLandmark] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(() => formatDateDDMMYYYY(new Date()));
  const [condition, setCondition] = useState('');
  const [quantity, setQuantity] = useState(DEFAULT_QUANTITY);
  const [unitPrice, setUnitPrice] = useState(DEFAULT_UNIT_PRICE);
  const [editPriceQty, setEditPriceQty] = useState(false);
  const [errors, setErrors] = useState<Partial<Record<keyof OrderFormInput, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [templateSavedNotice, setTemplateSavedNotice] = useState(false);
  const [isCustomSaved, setIsCustomSaved] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrors({});
    setSubmitError(null);
    setTemplateSavedNotice(false);

    const saved = loadOperatorOrderTemplate(operatorId, defaultSpecialist);
    setIsCustomSaved(hasCustomOperatorTemplate(saved, defaultSpecialist));

    if (editingOrder) {
      setModalTab('order');
      setCompany(editingOrder.company || saved.company);
      setProduct(editingOrder.product || saved.product);
      setSpecialist(editingOrder.specialist || defaultSpecialist);
      setClientName(editingOrder.clientName);
      setPhone(editingOrder.phone);
      setRegion(editingOrder.region);
      setDistrict(editingOrder.district);
      const districts = getDistrictsForRegion(editingOrder.region);
      setCustomDistrictMode(
        Boolean(
          editingOrder.district &&
            districts.length > 0 &&
            !isDistrictInRegion(editingOrder.region, editingOrder.district),
        ),
      );
      setLandmark(editingOrder.landmark);
      setDeliveryDate(editingOrder.deliveryDate);
      setCondition(editingOrder.condition || '');
      setQuantity(editingOrder.quantity);
      setUnitPrice(editingOrder.unitPrice);
      setEditPriceQty(
        editingOrder.quantity !== DEFAULT_QUANTITY ||
          editingOrder.unitPrice !== DEFAULT_UNIT_PRICE,
      );
    } else {
      setModalTab(initialMode);
      setCompany(saved.company);
      setProduct(saved.product);
      setSpecialist(saved.specialist);
      setClientName('');
      setPhone('');
      setRegion(saved.defaultRegion);
      setDistrict(saved.defaultDistrict);
      const districts = getDistrictsForRegion(saved.defaultRegion);
      setCustomDistrictMode(
        Boolean(
          saved.defaultDistrict &&
            districts.length > 0 &&
            !isDistrictInRegion(saved.defaultRegion, saved.defaultDistrict),
        ),
      );
      setLandmark('');
      setDeliveryDate(formatDateDDMMYYYY(new Date()));
      setCondition(saved.defaultCondition);
      setQuantity(saved.quantity);
      setUnitPrice(saved.unitPrice);
      setEditPriceQty(
        initialMode === 'template' ||
          saved.quantity !== DEFAULT_QUANTITY ||
          saved.unitPrice !== DEFAULT_UNIT_PRICE,
      );
    }
  }, [isOpen, editingOrder, operatorId, defaultSpecialist, initialMode]);

  const regionOptions = useMemo(() => {
    if (!region.trim()) return UZBEKISTAN_REGIONS;
    const exists = UZBEKISTAN_REGIONS.some(
      (r) => r.toLowerCase() === region.trim().toLowerCase(),
    );
    return exists ? UZBEKISTAN_REGIONS : [region.trim(), ...UZBEKISTAN_REGIONS];
  }, [region]);

  const regionDistricts = useMemo(() => getDistrictsForRegion(region), [region]);

  if (!isOpen) return null;

  const isEditing = Boolean(editingOrder);
  const isTemplateTab = !isEditing && modalTab === 'template';
  const totalAmount = Math.round(quantity * unitPrice);

  const handleRegionChange = (nextRegion: string) => {
    setRegion(nextRegion);
    setErrors((prev) => ({ ...prev, region: undefined, district: undefined }));
    if (!nextRegion.trim()) {
      setDistrict('');
      setCustomDistrictMode(false);
      return;
    }
    if (!isDistrictInRegion(nextRegion, district)) {
      setDistrict('');
      setCustomDistrictMode(false);
    }
  };

  const handleDistrictSelectChange = (value: string) => {
    setErrors((prev) => ({ ...prev, district: undefined }));
    if (value === '__custom__') {
      setCustomDistrictMode(true);
      setDistrict('');
      return;
    }
    setCustomDistrictMode(false);
    setDistrict(value);
  };

  const handleSaveAsTemplate = (closeAfter = false) => {
    const clean = saveOperatorOrderTemplate(
      operatorId,
      {
        company: company.trim() || DEFAULT_COMPANY,
        product: product.trim() || DEFAULT_PRODUCT,
        specialist: specialist.trim() || defaultSpecialist,
        quantity: Math.max(1, quantity || DEFAULT_QUANTITY),
        unitPrice: unitPrice > 0 ? unitPrice : DEFAULT_UNIT_PRICE,
        defaultRegion: region.trim(),
        defaultDistrict: district.trim(),
        defaultCondition: condition.trim(),
      },
      defaultSpecialist,
    );
    setCompany(clean.company);
    setProduct(clean.product);
    setSpecialist(clean.specialist);
    setQuantity(clean.quantity);
    setUnitPrice(clean.unitPrice);
    setIsCustomSaved(hasCustomOperatorTemplate(clean, defaultSpecialist));
    setTemplateSavedNotice(true);
    onTemplateUpdated?.();
    if (closeAfter) {
      setTimeout(() => {
        onClose();
      }, 250);
    } else {
      setTimeout(() => {
        setTemplateSavedNotice(false);
      }, 2200);
    }
  };

  const handleResetTemplate = () => {
    const base = resetOperatorOrderTemplate(operatorId, defaultSpecialist);
    setCompany(base.company);
    setProduct(base.product);
    setSpecialist(base.specialist);
    setQuantity(base.quantity);
    setUnitPrice(base.unitPrice);
    setRegion('');
    setDistrict('');
    setCustomDistrictMode(false);
    setCondition('');
    setIsCustomSaved(false);
    setTemplateSavedNotice(false);
    onTemplateUpdated?.();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();

    if (isTemplateTab) {
      handleSaveAsTemplate(true);
      return;
    }

    const payload: OrderFormInput = {
      company: company.trim() || DEFAULT_COMPANY,
      product: product.trim() || DEFAULT_PRODUCT,
      specialist: specialist.trim() || defaultSpecialist || DEFAULT_SPECIALIST,
      clientName: clientName.trim(),
      phone: phone.trim(),
      region: region.trim(),
      district: district.trim(),
      landmark: landmark.trim(),
      quantity,
      unitPrice,
      deliveryDate: deliveryDate.trim(),
      condition: condition.trim(),
    };

    const validation = validateOrderInput(payload);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    setSubmitError(null);
    setSubmitting(true);
    try {
      await onSubmit(payload);
      onClose();
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Buyurtmani saqlashda xatolik');
    } finally {
      setSubmitting(false);
    }
  };

  const previewTemplateText = formatOrderTemplate({
    company: company.trim() || DEFAULT_COMPANY,
    product: product.trim() || DEFAULT_PRODUCT,
    specialist: specialist.trim() || defaultSpecialist,
    clientName: 'Mijoz ismi',
    phone: '90xxxxxxx',
    region: region.trim() || 'Tanlanadi',
    district: district.trim() || 'Tanlanadi',
    landmark: 'Mo‘ljal',
    quantity,
    totalAmount,
    deliveryDate,
    condition: condition.trim() || '-',
  });

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-modal-title"
    >
      <div className="bento-card rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-[#232927] flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <h2 id="order-modal-title" className="text-lg font-bold text-[#F9FAFB]">
              {isEditing
                ? 'Zakasni tahrirlash'
                : isTemplateTab
                  ? 'Zakas shablonini moslash'
                  : 'Yangi zakas qo‘shish'}
            </h2>
            <p className="text-xs text-[#8E9694] mt-0.5">
              {isEditing
                ? 'Faqat "Zakas" statusidagi buyurtma ma’lumotlarini o‘zgartirish mumkin'
                : isTemplateTab
                  ? 'O‘zingizga qulay standart shablonni sozlang — keyingi har bir zakasda avtomatik to‘ldiriladi'
                  : 'Shabloningiz asosida to‘ldirilgan — kerakli maydonlarni kiriting'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Oynani yopish"
            className="w-10 h-10 rounded-xl text-[#8E9694] hover:text-[#F9FAFB] hover:bg-[#1C2120] flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col min-h-0 flex-1">
          <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {/* Mode Tabs when creating or customizing */}
          {!isEditing && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className="inline-flex items-center gap-1 p-1 bg-[#0B0E0D] border border-[#232927] rounded-xl"
                role="tablist"
                aria-label="Zakas yoki shablon rejimi"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={modalTab === 'order'}
                  onClick={() => setModalTab('order')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    modalTab === 'order'
                      ? 'bg-[#1C2120] text-[#F9FAFB] border border-[#22C55E]/35'
                      : 'text-[#8E9694] hover:text-[#F9FAFB]'
                  }`}
                >
                  Zakas kiritish
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={modalTab === 'template'}
                  onClick={() => setModalTab('template')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    modalTab === 'template'
                      ? 'bg-[#1C2120] text-[#F9FAFB] border border-[#22C55E]/35'
                      : 'text-[#8E9694] hover:text-[#F9FAFB]'
                  }`}
                >
                  Shablonni moslash
                </button>
              </div>

              {isCustomSaved && (
                <button
                  type="button"
                  onClick={handleResetTemplate}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-[#8E9694] hover:text-[#F9FAFB] bg-[#1C2120] border border-[#232927] rounded-lg transition-colors whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Standartga qaytarish</span>
                </button>
              )}
            </div>
          )}

          {/* Customizable Template Header (Kompaniya, Maxsulot, Mutaxasis) */}
          <div className="bg-[#0B0E0D] border border-[#232927] rounded-xl p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#8E9694]">
                Shablon sarlavhasi (o‘zgartirish mumkin)
              </span>
              {!isEditing && !isTemplateTab && (
                <button
                  type="button"
                  onClick={() => handleSaveAsTemplate(false)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors whitespace-nowrap ${
                    templateSavedNotice
                      ? 'bg-[#22C55E]/15 border-[#22C55E]/40 text-[#4ADE80]'
                      : 'bg-[#1C2120] border-[#232927] text-[#F9FAFB] hover:border-[#22C55E]/40'
                  }`}
                >
                  {templateSavedNotice ? (
                    <>
                      <Check className="w-3 h-3 text-[#22C55E]" />
                      <span>Shablon saqlandi</span>
                    </>
                  ) : (
                    <>
                      <Save className="w-3 h-3 text-[#22C55E]" />
                      <span>Shablonim sifatida saqlash</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="grid sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="order-company" className="text-[#8E9694] block">
                  Kompaniya
                </label>
                <input
                  id="order-company"
                  type="text"
                  maxLength={80}
                  value={company}
                  onChange={(e) => setCompany(e.target.value)}
                  placeholder={DEFAULT_COMPANY}
                  className="mt-1 w-full bg-[#1C2120] border border-[#232927] rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#F9FAFB] focus:outline-none focus:border-[#22C55E]/60"
                />
              </div>
              <div>
                <label htmlFor="order-product" className="text-[#8E9694] block">
                  Maxsulot
                </label>
                <input
                  id="order-product"
                  type="text"
                  maxLength={120}
                  value={product}
                  onChange={(e) => setProduct(e.target.value)}
                  placeholder={DEFAULT_PRODUCT}
                  className="mt-1 w-full bg-[#1C2120] border border-[#232927] rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#F9FAFB] focus:outline-none focus:border-[#22C55E]/60"
                />
              </div>
              <div>
                <label htmlFor="order-specialist" className="text-[#8E9694] block">
                  Mutaxasis
                </label>
                <input
                  id="order-specialist"
                  type="text"
                  maxLength={120}
                  value={specialist}
                  onChange={(e) => setSpecialist(e.target.value)}
                  className="mt-1 w-full bg-[#1C2120] border border-[#232927] rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#F9FAFB] focus:outline-none focus:border-[#22C55E]/60"
                />
              </div>
            </div>
          </div>

          {/* Client / Location / Condition Fields */}
          <div className="grid sm:grid-cols-2 gap-4">
            {!isTemplateTab && (
              <>
                <div>
                  <label htmlFor="order-client" className="block text-xs font-semibold text-[#8E9694] mb-1.5">
                    Klient *
                  </label>
                  <input
                    id="order-client"
                    type="text"
                    placeholder="Masalan: Достов Елбек"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#1C2120] border border-[#232927] rounded-xl text-[#F9FAFB] placeholder-[#8E9694]/60 focus:outline-none focus:border-[#22C55E]/60"
                  />
                  {errors.clientName && (
                    <p className="text-xs text-rose-400 mt-1">{errors.clientName}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="order-phone" className="block text-xs font-semibold text-[#8E9694] mb-1.5">
                    Nomer *
                  </label>
                  <input
                    id="order-phone"
                    type="tel"
                    placeholder="914673441"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono-num bg-[#1C2120] border border-[#232927] rounded-xl text-[#F9FAFB] placeholder-[#8E9694]/60 focus:outline-none focus:border-[#22C55E]/60"
                  />
                  {errors.phone && <p className="text-xs text-rose-400 mt-1">{errors.phone}</p>}
                </div>
              </>
            )}

            <div>
              <label htmlFor="order-region" className="block text-xs font-semibold text-[#8E9694] mb-1.5">
                {isTemplateTab ? 'Standart viloyat (ixtiyoriy)' : 'Viloyat *'}
              </label>
              <select
                id="order-region"
                value={region}
                onChange={(e) => handleRegionChange(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#1C2120] border border-[#232927] rounded-xl text-[#F9FAFB] focus:outline-none focus:border-[#22C55E]/60"
              >
                <option value="">
                  {isTemplateTab ? 'Tanlanmagan (har safar kiritiladi)' : 'Viloyatni tanlang'}
                </option>
                {regionOptions.map((reg) => (
                  <option key={reg} value={reg}>
                    {reg}
                  </option>
                ))}
              </select>
              {errors.region && <p className="text-xs text-rose-400 mt-1">{errors.region}</p>}
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label htmlFor="order-district" className="block text-xs font-semibold text-[#8E9694]">
                  {isTemplateTab ? 'Standart tuman (ixtiyoriy)' : 'Tuman *'}
                </label>
                {customDistrictMode && regionDistricts.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCustomDistrictMode(false);
                      setDistrict('');
                    }}
                    className="text-[11px] font-semibold text-[#22C55E] hover:underline"
                  >
                    Ro‘yxatdan tanlash
                  </button>
                )}
              </div>

              {regionDistricts.length > 0 && !customDistrictMode ? (
                <select
                  id="order-district"
                  value={district}
                  onChange={(e) => handleDistrictSelectChange(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#1C2120] border border-[#232927] rounded-xl text-[#F9FAFB] focus:outline-none focus:border-[#22C55E]/60"
                >
                  <option value="">Tuman / shaharni tanlang</option>
                  {regionDistricts.map((dist) => (
                    <option key={dist} value={dist}>
                      {dist}
                    </option>
                  ))}
                  <option value="__custom__">+ Boshqa tuman kiritish</option>
                </select>
              ) : regionDistricts.length === 0 && !region.trim() ? (
                <select
                  id="order-district"
                  value=""
                  disabled
                  className="w-full px-3.5 py-2.5 text-sm bg-[#1C2120]/50 border border-[#232927] rounded-xl text-[#8E9694] cursor-not-allowed"
                >
                  <option value="">Avval viloyatni tanlang</option>
                </select>
              ) : (
                <input
                  id="order-district"
                  type="text"
                  placeholder="Tuman nomini kiriting"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#1C2120] border border-[#232927] rounded-xl text-[#F9FAFB] placeholder-[#8E9694]/60 focus:outline-none focus:border-[#22C55E]/60"
                />
              )}
              {errors.district && (
                <p className="text-xs text-rose-400 mt-1">{errors.district}</p>
              )}
            </div>

            {!isTemplateTab && (
              <>
                <div className="sm:col-span-2">
                  <label htmlFor="order-landmark" className="block text-xs font-semibold text-[#8E9694] mb-1.5">
                    Orentr *
                  </label>
                  <input
                    id="order-landmark"
                    type="text"
                    placeholder="56 maktab"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#1C2120] border border-[#232927] rounded-xl text-[#F9FAFB] placeholder-[#8E9694]/60 focus:outline-none focus:border-[#22C55E]/60"
                  />
                  {errors.landmark && (
                    <p className="text-xs text-rose-400 mt-1">{errors.landmark}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="order-delivery-date" className="block text-xs font-semibold text-[#8E9694] mb-1.5">
                    Yetqazish kuni *
                  </label>
                  <input
                    id="order-delivery-date"
                    type="text"
                    placeholder="05.12.2026"
                    value={deliveryDate}
                    onChange={(e) => setDeliveryDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono-num bg-[#1C2120] border border-[#232927] rounded-xl text-[#F9FAFB] placeholder-[#8E9694]/60 focus:outline-none focus:border-[#22C55E]/60"
                  />
                  {errors.deliveryDate && (
                    <p className="text-xs text-rose-400 mt-1">{errors.deliveryDate}</p>
                  )}
                </div>
              </>
            )}

            <div className={isTemplateTab ? 'sm:col-span-2' : ''}>
              <label htmlFor="order-condition" className="block text-xs font-semibold text-[#8E9694] mb-1.5">
                {isTemplateTab ? 'Standart kasallik izohi (ixtiyoriy)' : 'Kasallik'}
              </label>
              <input
                id="order-condition"
                type="text"
                placeholder="Davleniya, bogim ogriqlari"
                value={condition}
                onChange={(e) => setCondition(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#1C2120] border border-[#232927] rounded-xl text-[#F9FAFB] placeholder-[#8E9694]/60 focus:outline-none focus:border-[#22C55E]/60"
              />
              {errors.condition && (
                <p className="text-xs text-rose-400 mt-1">{errors.condition}</p>
              )}
            </div>
          </div>

          {/* Son & Narx section */}
          <div className="bg-[#0B0E0D] border border-[#232927] rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-6 text-sm">
                <div>
                  <span className="text-[#8E9694] text-xs block">Son</span>
                  <span className="font-bold font-mono-num text-[#F9FAFB]">{quantity}</span>
                </div>
                <div>
                  <span className="text-[#8E9694] text-xs block">Narx (dona)</span>
                  <span className="font-bold font-mono-num text-[#F9FAFB]">
                    {formatUzs(unitPrice)}
                  </span>
                </div>
                <div>
                  <span className="text-[#8E9694] text-xs block">Jami summa</span>
                  <span className="font-bold font-mono-num text-[#22C55E]">
                    {formatUzs(totalAmount)} so‘m
                  </span>
                </div>
              </div>

              {!isTemplateTab && (
                <button
                  type="button"
                  onClick={() => setEditPriceQty((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#F9FAFB] bg-[#1C2120] hover:bg-[#232927] border border-[#232927] rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#22C55E]" />
                  <span>{editPriceQty ? 'Yopish' : 'Son va narxni o‘zgartirish'}</span>
                </button>
              )}
            </div>

            {(editPriceQty || isTemplateTab) && (
              <div className="pt-3 border-t border-[#232927] grid sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="order-qty" className="block text-xs font-semibold text-[#8E9694] mb-1">
                    Son
                  </label>
                  <input
                    id="order-qty"
                    type="number"
                    min={1}
                    max={1000}
                    value={quantity}
                    onChange={(e) => setQuantity(Math.max(1, Number.parseInt(e.target.value || '1', 10)))}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-[#1C2120] border border-[#232927] rounded-xl text-[#F9FAFB] focus:outline-none focus:border-[#22C55E]/60"
                  />
                  {errors.quantity && (
                    <p className="text-xs text-rose-400 mt-1">{errors.quantity}</p>
                  )}
                </div>
                <div>
                  <label htmlFor="order-price" className="block text-xs font-semibold text-[#8E9694] mb-1">
                    Narx (so‘m)
                  </label>
                  <input
                    id="order-price"
                    type="text"
                    value={formatUzs(unitPrice)}
                    onChange={(e) => setUnitPrice(parseUzsInput(e.target.value))}
                    className="w-full px-3 py-2 text-sm font-mono-num bg-[#1C2120] border border-[#232927] rounded-xl text-[#F9FAFB] focus:outline-none focus:border-[#22C55E]/60"
                  />
                  {errors.unitPrice && (
                    <p className="text-xs text-rose-400 mt-1">{errors.unitPrice}</p>
                  )}
                </div>
              </div>
            )}
          </div>

          {isTemplateTab && (
            <div className="bg-[#0B0E0D] border border-[#232927] rounded-xl p-4 space-y-2">
              <div className="text-[11px] font-semibold text-[#8E9694]">
                Shablon ko‘rinishi (nusxalash formati)
              </div>
              <pre className="text-xs font-mono-num text-[#F9FAFB]/90 whitespace-pre-wrap leading-relaxed">
                {previewTemplateText}
              </pre>
            </div>
          )}

          {submitError && (
            <div role="alert" className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-xs text-rose-300">
              {submitError}
            </div>
          )}
          </div>

          <div className="px-6 py-4 border-t border-[#232927] bg-[#131716] flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 text-sm font-semibold text-[#8E9694] hover:text-[#F9FAFB] hover:bg-[#1C2120] rounded-xl transition-colors whitespace-nowrap"
            >
              Bekor qilish
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 text-sm font-bold text-[#06130B] bg-[#22C55E] hover:bg-[#16A34A] disabled:opacity-60 rounded-xl transition-colors whitespace-nowrap"
            >
              {submitting
                ? 'Saqlanmoqda...'
                : isTemplateTab
                  ? 'Shablonni saqlash'
                  : isEditing
                    ? 'O‘zgarishlarni saqlash'
                    : 'Zakasni saqlash'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
