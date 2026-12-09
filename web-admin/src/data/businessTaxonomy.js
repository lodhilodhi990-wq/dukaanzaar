// Authoritative Universal Business Taxonomy for DukaanZaar POS & SaaS
// 25 Main Business Categories (CAT-01..CAT-25), 175+ Distinct Business Types, and 15+ Specialized Modules.

export const SPECIALIZED_MODULES = [
  { code: 'TECHNOLOGY', name: 'Technology & Serial/IMEI', icon: '📱', description: 'Brand, model, variants, serial number, IMEI & warranty', fields: ['brand', 'model', 'variant', 'serialNumber', 'imei', 'warrantyMonths'] },
  { code: 'GROCERY', name: 'Grocery & Kiryana', icon: '🛒', description: 'Piece, packet, box, carton, barcode & expiry', fields: ['brand', 'unit', 'barcode', 'expiryDate', 'wholesalePrice'] },
  { code: 'PHARMACY', name: 'Pharmacy & Medical', icon: '💊', description: 'Medicine batch, expiry blocking, strength & dosage form', fields: ['brand', 'batchNumber', 'expiryDate', 'strength', 'dosageForm'] },
  { code: 'BAKERY', name: 'Bakery & Kitchen Production', icon: '🥐', description: 'Recipes, ingredients, production stock & wastage', fields: ['unit', 'expiryDate', 'recipeIngredients', 'wastage'] },
  { code: 'RESTAURANT', name: 'Restaurant & KOT', icon: '🍽️', description: 'Tables, menu, modifiers, dine-in/takeaway & kitchen tickets', fields: ['modifiers', 'prepTime', 'tableNo', 'orderType'] },
  { code: 'CLOTHING', name: 'Clothing & Footwear', icon: '👕', description: 'Size, color, design & article number variants', fields: ['brand', 'size', 'color', 'design', 'articleNumber'] },
  { code: 'FRUIT_VEG', name: 'Weighted Produce', icon: '🍎', description: 'Gram, kilogram & weight-based instant checkout', fields: ['unit', 'origin', 'grade'] },
  { code: 'JEWELLERY', name: 'Jewellery & Precious Metals', icon: '💍', description: 'Gram, tola, purity (24K/22K/21K) & making charges', fields: ['weightGrams', 'tola', 'purity', 'makingCharges'] },
  { code: 'HARDWARE', name: 'Hardware & Construction', icon: '🔧', description: 'Feet, meter, bundle, piece & dimension specs', fields: ['brand', 'unit', 'size', 'material'] },
  { code: 'WHOLESALE', name: 'Wholesale & Distribution', icon: '🏭', description: 'Bulk pricing, carton conversion, dealer ledger & tier discounts', fields: ['wholesalePrice', 'cartonQty', 'minOrderQty'] },
  { code: 'DIGITAL_SERVICES', name: 'Digital & Financial Services', icon: '📲', description: 'EasyPaisa/JazzCash cash-in/out, commission, reference & Easyload', fields: ['serviceType', 'commissionRate', 'operator', 'transactionRef'], isServiceOnly: true },
  { code: 'REPAIR_SHOP', name: 'Repair & Job Cards', icon: '🛠️', description: 'Job cards, device info, fault notes, advance payment & delivery status', fields: ['deviceModel', 'imeiOrSerial', 'faultNotes', 'advancePaid', 'repairStatus'], isServiceOnly: true },
  { code: 'SALON', name: 'Salon & Beauty Services', icon: '💇', description: 'Service catalog, appointments & staff commission', fields: ['durationMinutes', 'staffCommissionPct', 'serviceCategory'], isServiceOnly: true },
  { code: 'RENTAL', name: 'Rental & Equipment Hire', icon: '📦', description: 'Rental duration, security deposit, return date & return status', fields: ['dailyRate', 'securityDeposit', 'rentalDuration', 'returnDate'], isServiceOnly: true },
  { code: 'CUSTOM_BUSINESS', name: 'Custom Fields & Units', icon: '⚙️', description: 'Custom attributes, units, categories & configurable workflow', fields: ['customAttributes', 'unit'] }
];

const RAW_TAXONOMY = [
  {
    code: 'CAT-01', name: 'Grocery & General Store', urduName: 'کریانہ اور جنرل اسٹور', icon: '🛒',
    description: 'Daily household groceries, kiryana staples, supermarkets, organic & dry fruits',
    defaultUnits: ['pcs', 'pack', 'kg', 'g', 'ltr', 'box', 'carton'],
    modules: ['GROCERY'],
    types: [
      'General Store', 'Kiryana Store', 'Supermarket', 'Hypermarket', 'Mini Mart',
      'Departmental Store', 'Utility Store', 'Wholesale Grocery', 'Organic Food Store', 'Dry Fruit Shop'
    ]
  },
  {
    code: 'CAT-02', name: 'Technology & Electronics', urduName: 'موبائل، کمپیوٹر اور الیکٹرانکس', icon: '📱',
    description: 'Mobiles, laptops, CCTV, solar systems, batteries, UPS & gaming accessories',
    defaultUnits: ['pcs', 'box', 'set', 'mtr'],
    modules: ['TECHNOLOGY'],
    types: [
      'Mobile Accessories Shop', 'Mobile Phone Shop', 'Mobile Repair Shop', 'Computer Shop',
      'Laptop Shop', 'Computer Accessories Shop', 'Electronics Store', 'Home Appliances Store',
      'CCTV Camera Shop', 'Solar Equipment Shop', 'Battery Shop', 'UPS and Inverter Shop', 'Gaming Accessories Shop'
    ]
  },
  {
    code: 'CAT-03', name: 'Medical & Healthcare', urduName: 'میڈیکل اسٹور اور فارمیسی', icon: '💊',
    description: 'Medicines, pharmacies, surgical supplies, optical, herbal & veterinary clinics',
    defaultUnits: ['strip', 'box', 'bottle', 'pcs', 'pack'],
    modules: ['PHARMACY'],
    types: [
      'Medical Store', 'Pharmacy', 'Surgical Equipment Store', 'Herbal Medicine Store',
      'Homeopathic Store', 'Optical Shop', 'Medical Equipment Store', 'Veterinary Medicine Store'
    ]
  },
  {
    code: 'CAT-04', name: 'Bakery & Sweets', urduName: 'بیکری اور مٹھائی', icon: '🥐',
    description: 'Fresh breads, cakes, mithai, biscuits, nimco, chocolates & ice cream',
    defaultUnits: ['kg', 'g', 'pcs', 'box', 'pack'],
    modules: ['BAKERY', 'FRUIT_VEG'],
    types: [
      'Bakery', 'Mithai Shop', 'Cake Shop', 'Biscuit Shop',
      'Chocolate Shop', 'Nimco Shop', 'Ice Cream Shop', 'Dessert Shop'
    ]
  },
  {
    code: 'CAT-05', name: 'Restaurant & Food', urduName: 'ریسٹورنٹ اور فوڈ', icon: '🍽️',
    description: 'Dine-in restaurants, fast food, BBQ, biryani, tea hotels & catering',
    defaultUnits: ['plate', 'pcs', 'serving', 'cup', 'kg'],
    modules: ['RESTAURANT'],
    types: [
      'Restaurant', 'Fast Food Shop', 'Burger Shop', 'Pizza Shop', 'Biryani Shop',
      'BBQ Shop', 'Tea Hotel', 'Coffee Shop', 'Juice Shop', 'Shawarma Shop',
      'Food Truck', 'Catering Business'
    ]
  },
  {
    code: 'CAT-06', name: 'Clothing & Fashion', urduName: 'ملبوسات اور فیشن', icon: '👕',
    description: 'Garments, boutiques, unstitched fabrics, abaya, uniforms & tailoring',
    defaultUnits: ['pcs', 'suit', 'mtr', 'pair', 'set'],
    modules: ['CLOTHING'],
    types: [
      'Garments Shop', 'Ladies Clothing Store', 'Gents Clothing Store', 'Kids Clothing Store',
      'Boutique', 'Fabric Shop', 'Abaya and Hijab Shop', 'Hosiery Shop', 'Uniform Shop', 'Tailoring Shop'
    ]
  },
  {
    code: 'CAT-07', name: 'Shoes & Leather', urduName: 'جوتے اور چمڑے کی مصنوعات', icon: '👟',
    description: 'Shoes, sandals, leather bags, belts & wallets',
    defaultUnits: ['pair', 'pcs', 'box'],
    modules: ['CLOTHING'],
    types: ['Shoes Shop', 'Sandal Shop', 'Leather Goods Shop', 'Bags Shop', 'Belt and Wallet Shop']
  },
  {
    code: 'CAT-08', name: 'Beauty & Cosmetics', urduName: 'کاسمیٹکس اور بیوٹی سیلون', icon: '💄',
    description: 'Cosmetics, perfumes, attar, beauty parlours, barber shops & salons',
    defaultUnits: ['pcs', 'ml', 'bottle', 'pack', 'service'],
    modules: ['GROCERY', 'SALON'],
    types: ['Cosmetics Shop', 'Perfume Shop', 'Attar Shop', 'Makeup Store', 'Beauty Parlour', 'Barber Shop', 'Salon']
  },
  {
    code: 'CAT-09', name: 'Fruits, Vegetables & Meat', urduName: 'پھل، سبزیاں اور گوشت', icon: '🥬',
    description: 'Fresh produce, chicken, mutton/beef meat, fish, eggs & frozen foods',
    defaultUnits: ['kg', 'g', 'doz', 'pcs', 'pack'],
    modules: ['FRUIT_VEG'],
    types: ['Fruit Shop', 'Vegetable Shop', 'Meat Shop', 'Chicken Shop', 'Fish Shop', 'Egg Shop', 'Frozen Food Store']
  },
  {
    code: 'CAT-10', name: 'Dairy & Beverages', urduName: 'دودھ، دہی اور مشروبات', icon: '🥛',
    description: 'Fresh milk, yogurt, lassi, cold drinks & mineral water supply',
    defaultUnits: ['ltr', 'kg', 'bottle', 'crate', 'pack'],
    modules: ['FRUIT_VEG', 'GROCERY'],
    types: ['Milk Shop', 'Dairy Store', 'Yogurt Shop', 'Cold Drink Shop', 'Mineral Water Shop']
  },
  {
    code: 'CAT-11', name: 'Hardware & Construction', urduName: 'ہارڈویئر اور تعمیراتی سامان', icon: '🔧',
    description: 'Tools, paints, cement, steel, sanitary, tiles, glass & plumbing materials',
    defaultUnits: ['pcs', 'ft', 'mtr', 'kg', 'bag', 'bundle', 'ltr'],
    modules: ['HARDWARE'],
    types: [
      'Hardware Store', 'Paint Shop', 'Cement Store', 'Steel and Iron Store',
      'Sanitary Store', 'Tiles and Marble Shop', 'Glass Shop', 'Plumbing Material Shop', 'Construction Material Store'
    ]
  },
  {
    code: 'CAT-12', name: 'Electrical Store', urduName: 'الیکٹریکل اسٹور', icon: '💡',
    description: 'Cables, LED lighting, fans, breakers, switches & sockets',
    defaultUnits: ['pcs', 'mtr', 'coil', 'box'],
    modules: ['HARDWARE', 'TECHNOLOGY'],
    types: ['Electrical Equipment Shop', 'Lighting Shop', 'Fan Shop', 'Electric Wire Shop', 'Switch and Socket Shop']
  },
  {
    code: 'CAT-13', name: 'Automobile & Spare Parts', urduName: 'آٹو پارٹس اور ورکشاپ', icon: '🏍️',
    description: 'Bike/car spare parts, tyres, engine oils, showrooms & repair workshops',
    defaultUnits: ['pcs', 'ltr', 'set', 'pair'],
    modules: ['HARDWARE', 'REPAIR_SHOP'],
    types: [
      'Bike Spare Parts Shop', 'Car Spare Parts Shop', 'Tyre Shop', 'Engine Oil Shop',
      'Auto Accessories Shop', 'Bike Showroom', 'Car Showroom', 'Auto Workshop'
    ]
  },
  {
    code: 'CAT-14', name: 'Stationery & Education', urduName: 'اسٹیشنری اور کتب خانہ', icon: '📚',
    description: 'Books, school/office stationery, photocopy, printing & composing centers',
    defaultUnits: ['pcs', 'pack', 'doz', 'box', 'page'],
    modules: ['GROCERY'],
    types: [
      'Stationery Shop', 'Book Shop', 'School Supplies Store',
      'Photocopy Shop', 'Printing Shop', 'Computer Printing Centre'
    ]
  },
  {
    code: 'CAT-15', name: 'Jewellery & Accessories', urduName: 'جیولری اور گھڑیاں', icon: '💍',
    description: 'Gold, silver, artificial jewellery, watches & fashion accessories',
    defaultUnits: ['g', 'tola', 'pcs', 'set'],
    modules: ['JEWELLERY'],
    types: ['Gold Jewellery Shop', 'Silver Jewellery Shop', 'Artificial Jewellery Shop', 'Watch Shop', 'Fashion Accessories Shop']
  },
  {
    code: 'CAT-16', name: 'Furniture & Home', urduName: 'فرنیچر اور گھریلو سامان', icon: '🛋️',
    description: 'Furniture, mattresses, carpets, curtains, crockery & kitchenware',
    defaultUnits: ['pcs', 'set', 'mtr', 'sq_ft'],
    modules: ['CLOTHING', 'HARDWARE'],
    types: [
      'Furniture Shop', 'Mattress Shop', 'Carpet Shop', 'Curtain Shop',
      'Crockery Shop', 'Kitchenware Shop', 'Plastic Goods Shop', 'Home Decoration Store'
    ]
  },
  {
    code: 'CAT-17', name: 'Paan & Confectionery', urduName: 'پان اور کنفیکشنری', icon: '🍬',
    description: 'Paan, chaliya, supari, candies, chips & quick counter snacks',
    defaultUnits: ['pcs', 'pack', 'box', 'g'],
    modules: ['GROCERY'],
    types: ['Paan Shop', 'Chaliya Shop', 'Supari Shop', 'Confectionery Shop', 'Snacks Shop']
  },
  {
    code: 'CAT-18', name: 'Agriculture & Farming', urduName: 'زراعت، بیج اور کھاد', icon: '🌾',
    description: 'Seeds, fertilizers, agro equipment, poultry/animal feed & nurseries',
    defaultUnits: ['bag', 'kg', 'ltr', 'pcs', 'pack'],
    modules: ['GROCERY', 'WHOLESALE'],
    types: ['Seed Store', 'Fertilizer Shop', 'Agricultural Equipment Store', 'Animal Feed Store', 'Poultry Feed Store', 'Plant Nursery']
  },
  {
    code: 'CAT-19', name: 'Sports & Toys', urduName: 'کھیلوں کا سامان اور کھلونے', icon: '🏏',
    description: 'Cricket/sports gear, gym fitness, toys, gaming goods & bicycles',
    defaultUnits: ['pcs', 'pair', 'set', 'box'],
    modules: ['TECHNOLOGY'],
    types: ['Sports Shop', 'Gym Equipment Shop', 'Toys Shop', 'Gaming Products Shop', 'Bicycle Shop']
  },
  {
    code: 'CAT-20', name: 'Gifts & Events', urduName: 'گفٹ اور ایونٹس', icon: '🎁',
    description: 'Gift packs, flower bouquets, party supplies & wedding accessories',
    defaultUnits: ['pcs', 'set', 'pack', 'bouquet'],
    modules: ['CUSTOM_BUSINESS'],
    types: ['Gift Shop', 'Flower Shop', 'Party Supplies Shop', 'Wedding Accessories Shop']
  },
  {
    code: 'CAT-21', name: 'Digital & Financial Services', urduName: 'ڈیجیٹل اور فنانشل سروسز', icon: '📲',
    description: 'EasyPaisa, JazzCash, Easyload, SIM packages, utility bills & online centres',
    defaultUnits: ['service', 'txn', 'pack'],
    modules: ['DIGITAL_SERVICES'],
    types: [
      'EasyPaisa Shop', 'JazzCash Shop', 'Easyload Shop',
      'SIM and Internet Packages Shop', 'Online Services Centre', 'Bill Payment Centre', 'Online Application Centre'
    ]
  },
  {
    code: 'CAT-22', name: 'Repair & Maintenance', urduName: 'مرمت اور سروس سینٹر', icon: '🛠️',
    description: 'AC, fridge, electronics, computer, watch & electrical repair workshops',
    defaultUnits: ['job', 'service', 'pcs'],
    modules: ['REPAIR_SHOP', 'TECHNOLOGY'],
    types: [
      'AC Repair Shop', 'Refrigerator Repair Shop', 'Electronics Repair Shop',
      'Computer Repair Shop', 'Watch Repair Shop', 'Electrical Repair Centre'
    ]
  },
  {
    code: 'CAT-23', name: 'Wholesale & Distribution', urduName: 'ہول سیل اور ڈسٹری بیوشن', icon: '🏭',
    description: 'Bulk wholesale stores, distribution agencies, warehouses & cash and carry',
    defaultUnits: ['carton', 'box', 'bag', 'kg', 'pcs'],
    modules: ['WHOLESALE', 'GROCERY'],
    types: ['Wholesale Store', 'Distribution Agency', 'Import and Export Business', 'Warehouse', 'Cash and Carry Store']
  },
  {
    code: 'CAT-24', name: 'Other Businesses', urduName: 'دیگر کاروبار', icon: '🏪',
    description: 'Pet care, laundry, dry cleaning, scrap, second hand, rentals & packaging',
    defaultUnits: ['pcs', 'kg', 'day', 'service', 'pack'],
    modules: ['RENTAL', 'CUSTOM_BUSINESS'],
    types: [
      'Pet Shop', 'Laundry Shop', 'Dry Cleaning Shop', 'Scrap Shop',
      'Second Hand Goods Store', 'Rental Equipment Shop', 'Packaging Material Shop'
    ]
  },
  {
    code: 'CAT-25', name: 'Custom Business', urduName: 'کسٹم کاروبار', icon: '⚙️',
    description: 'Online sellers, home businesses, multi-category & fully custom shops',
    defaultUnits: ['pcs', 'pack', 'kg', 'service'],
    modules: ['CUSTOM_BUSINESS'],
    types: ['Online Store', 'Home-Based Business', 'Multi-Category Store', 'Custom Shop']
  }
];

function slugCode(str) {
  return String(str).toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');
}

function buildFieldSchemaForModules(moduleCodes) {
  const seen = new Set();
  const defs = [
    { key: 'name', label: 'Product / Service Name', type: 'text', required: true },
    { key: 'price', label: 'Selling Price (PKR)', type: 'number', required: true },
    { key: 'cost', label: 'Purchase Cost (PKR)', type: 'number', required: false },
    { key: 'unit', label: 'Unit', type: 'select', required: true }
  ];
  for (const d of defs) seen.add(d.key);

  const moduleMap = Object.fromEntries(SPECIALIZED_MODULES.map((m) => [m.code, m]));
  for (const mc of moduleCodes) {
    const mod = moduleMap[mc];
    if (!mod) continue;
    for (const f of mod.fields || []) {
      if (seen.has(f)) continue;
      seen.add(f);
      defs.push({
        key: f,
        label: f.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
        type: f.toLowerCase().includes('date') ? 'date' : f.toLowerCase().includes('price') || f.toLowerCase().includes('qty') || f.toLowerCase().includes('months') || f.toLowerCase().includes('grams') || f.toLowerCase().includes('rate') || f.toLowerCase().includes('paid') || f.toLowerCase().includes('deposit') || f.toLowerCase().includes('charges') ? 'number' : 'text',
        required: mc === 'PHARMACY' && (f === 'batchNumber' || f === 'expiryDate')
      });
    }
  }
  return defs;
}

export const BUSINESS_CATEGORIES = RAW_TAXONOMY.map((cat, idx) => ({
  id: cat.code,
  code: cat.code,
  name: cat.name,
  urduName: cat.urduName,
  icon: cat.icon,
  description: cat.description,
  sortOrder: idx + 1,
  active: true
}));

export const BUSINESS_TYPES = [];

for (const cat of RAW_TAXONOMY) {
  for (const typeName of cat.types) {
    const code = `BT_${cat.code.replace('-', '')}_${slugCode(typeName)}`;
    const lower = typeName.toLowerCase();
    const modules = [...cat.modules];
    if (lower.includes('repair') && !modules.includes('REPAIR_SHOP')) modules.push('REPAIR_SHOP');
    if (lower.includes('wholesale') && !modules.includes('WHOLESALE')) modules.push('WHOLESALE');
    if (lower.includes('rental') && !modules.includes('RENTAL')) modules.push('RENTAL');
    if ((lower.includes('easypaisa') || lower.includes('jazzcash') || lower.includes('easyload')) && !modules.includes('DIGITAL_SERVICES')) {
      modules.push('DIGITAL_SERVICES');
    }

    BUSINESS_TYPES.push({
      id: code,
      code,
      categoryId: cat.code,
      categoryCode: cat.code,
      categoryName: cat.name,
      name: typeName,
      icon: cat.icon,
      description: `${typeName} workflow under ${cat.name}`,
      defaultUnits: cat.defaultUnits,
      enabledModules: [...new Set(modules)],
      fieldSchema: buildFieldSchemaForModules(modules),
      dashboardConfig: {
        widgets: ['today_sales', 'net_profit', 'low_stock', 'udhaar_due'],
        quickActions: modules.includes('DIGITAL_SERVICES') ? ['new_sale', 'digital_txn', 'ai_entry'] : ['new_sale', 'scan_checkout', 'add_product', 'print_labels']
      },
      aiContextPrompt: `Business Type: ${typeName} (${cat.name}). Enabled modules: ${modules.join(', ')}. Default units: ${cat.defaultUnits.join(', ')}.`,
      receiptConfig: { showWarranty: modules.includes('TECHNOLOGY'), showBatchExpiry: modules.includes('PHARMACY'), showKOT: modules.includes('RESTAURANT') },
      active: true
    });
  }
}

export function getBusinessTypeById(idOrCode) {
  if (!idOrCode) return null;
  const key = String(idOrCode).trim().toUpperCase();
  return (
    BUSINESS_TYPES.find((t) => t.id === key || t.code === key || t.name.toUpperCase() === key) || null
  );
}

const WEIGHT_MODULES = new Set(['GROCERY', 'FRUIT_VEG', 'BAKERY', 'JEWELLERY', 'WHOLESALE', 'CUSTOM_BUSINESS']);
const WEIGHT_UNITS = new Set(['kg', 'g', 'gram', 'grams', 'ltr', 'ml']);

/**
 * Returns the ordered list of allowed measurement units for a shop's primary +
 * secondary business types (e.g. Tech -> ['pcs','box','set','mtr','pack'];
 * Medical -> ['strip','box','bottle','pcs','pack']).
 */
export function getUnitsForShop(shop) {
  const units = [];
  const addUnits = (btId) => {
    const bt = getBusinessTypeById(btId);
    if (bt?.defaultUnits) {
      for (const u of bt.defaultUnits) {
        if (!units.includes(u)) units.push(u);
      }
    }
  };
  addUnits(shop?.businessTypeId);
  if (Array.isArray(shop?.additionalBusinessTypeIds)) {
    for (const extraId of shop.additionalBusinessTypeIds) addUnits(extraId);
  }
  if (units.length === 0) {
    return ['pcs', 'pack', 'box', 'set', 'unit'];
  }
  if (!units.includes('pcs')) units.unshift('pcs');
  return units;
}

/**
 * Returns true only when the shop's business category/modules actually use
 * weight-based (gram/kg) billing (e.g. Grocery, Produce, Bakery, Jewellery).
 */
export function shopSupportsWeightBilling(shop) {
  const units = getUnitsForShop(shop);
  if (units.some((u) => WEIGHT_UNITS.has(String(u).toLowerCase()))) return true;
  const bt = getBusinessTypeById(shop?.businessTypeId);
  const modules = Array.isArray(shop?.enabledModules) && shop.enabledModules.length > 0
    ? shop.enabledModules
    : (bt?.enabledModules || []);
  return modules.some((m) => WEIGHT_MODULES.has(m));
}
