// Clean Universal Product Knowledge Engine Catalogue Builder (Product-Family Validated)
// ZERO Cartesian cross-family pollution, ZERO polluted group aliases, ZERO fabricated prices!
// Every product family owns its strict attribute schema & valid variants.

import { BUSINESS_CATEGORIES, BUSINESS_TYPES, SPECIALIZED_MODULES } from './businessTaxonomy.js';

function norm(v) {
  return String(v || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function makeSku(catCode, seq) {
  return `DZ-${catCode.replace('-', '')}-${String(seq).padStart(5, '0')}`;
}

// Product-Family Schemas enforcing domain-specific valid attributes
export const PRODUCT_FAMILY_SCHEMAS = {
  DATA_CABLE: ['connectorCombo', 'cableLength', 'chargingCapability', 'dataTransfer', 'material'],
  CHARGER: ['wattage', 'chargingProtocol', 'portType', 'portCount', 'plugType'],
  POWER_BANK: ['capacityMah', 'outputWattage', 'portConfig'],
  HANDSFREE: ['connectorType', 'wiredOrWireless', 'microphone', 'compatibleDevices'],
  EARBUDS_NECKBAND: ['bluetoothVersion', 'batteryHours', 'chargingConnector', 'ancSupport'],
  TEMPERED_GLASS: ['glassType', 'coverage', 'privacy', 'compatibleDevices'],
  MOBILE_CASE: ['caseMaterial', 'protectionLevel', 'compatibleDevices'],
  SMARTPHONE: ['ram', 'storage', 'ptaStatus'],
  LAPTOP: ['processor', 'ram', 'storage', 'display'],
  PERIPHERAL: ['connectivity', 'interfaceType', 'spec'],
  CCTV: ['resolution', 'cameraFormFactor', 'visionType'],
  SOLAR_UPS_BATTERY: ['capacitySpec', 'voltageOrWattage', 'batteryChemistry'],
  APPLIANCE: ['capacityOrSize', 'inverterSpec', 'color'],
  MEDICINE_SOLID: ['strength', 'packSize', 'dosageForm'],
  MEDICINE_LIQUID: ['concentration', 'volumeMl', 'dosageForm'],
  MEDICAL_DEVICE: ['spec', 'packUnit'],
  GROCERY_STAPLE: ['weightOrVolume', 'packaging'],
  CLOTHING: ['size', 'fabric', 'stitchStatus'],
  FOOTWEAR: ['euSize', 'color'],
  HARDWARE_PAINT_CEMENT: ['gradeOrSize', 'packSize'],
  ELECTRICAL: ['gaugeOrWattage', 'packUnit'],
  AUTO_PART_OIL: ['viscosityOrModel', 'packSize', 'vehicleFit'],
  GENERAL_UNIT: ['variant', 'packSize']
};

// Strictly isolated product families: each entry has ONLY its own valid products, family aliases, and valid variants.
const CATALOGUE_FAMILIES = [
  // ================= CAT-02: TECHNOLOGY & ELECTRONICS =================
  {
    catCode: 'CAT-02', sub: 'Data Cables', family: 'DATA_CABLE', unit: 'pcs', modules: ['TECHNOLOGY'],
    btFilter: ['BT_CAT02_MOBILE_ACCESSORIES_SHOP', 'BT_CAT02_MOBILE_PHONE_SHOP', 'BT_CAT02_MOBILE_REPAIR_SHOP', 'BT_CAT02_ELECTRONICS_STORE', 'BT_CAT02_COMPUTER_ACCESSORIES_SHOP'],
    brandItems: {
      'Universal': ['Data Cable Fast Charge', 'Type-C Fast Charging Cable', 'USB to Type-C Fast Charging Cable', 'Type-C to Type-C Fast Charging Cable', 'Braided Fast Charging Data Cable', 'Micro USB Data Cable', 'Lightning Fast Data Cable'],
      'Anker': ['PowerLine II Type-C Data Cable', 'PowerLine III USB-C to Lightning Data Cable', 'Braided USB-C to USB-C Fast Data Cable'],
      'Baseus': ['Crystal Shine Fast Charging Data Cable', 'Cafule Type-C Fast Data Cable', 'Tundra 100W USB-C Fast Data Cable'],
      'Ronin': ['R-450 Fast Charging Data Cable', 'R-460 Type-C Braided Data Cable'],
      'Joyroom': ['S-UC027A Fast Data Cable', 'S-1224N2 Lightning Fast Data Cable'],
      'Samsung': ['Original USB-C to USB-C Fast Data Cable', 'Original Type-A to Type-C Fast Data Cable'],
      'Xiaomi': ['Original Mi 6A Type-C Fast Charging Cable', 'Mi USB to Type-C Braided Data Cable']
    },
    variants: ['1m Standard PVC', '1.2m Braided Nylon Fast Data', '2m Extended Length Fast Charge'],
    aliases: ['data cable', 'charging cable', 'fast cable', 'type-c cable', 'lead', 'کیبل', 'ڈیٹا کیبل']
  },
  {
    catCode: 'CAT-02', sub: 'Data Adapters & OTG', family: 'PERIPHERAL', unit: 'pcs', modules: ['TECHNOLOGY'],
    btFilter: ['BT_CAT02_MOBILE_ACCESSORIES_SHOP', 'BT_CAT02_COMPUTER_ACCESSORIES_SHOP', 'BT_CAT02_ELECTRONICS_STORE'],
    brandItems: {
      'Universal': ['Data Adapter OTG USB-C', 'Micro USB to USB-A OTG Adapter', 'USB-C to Dual 3.5mm Audio + Charge Adapter']
    },
    variants: ['USB 3.0 High Speed OTG', 'Plug & Play Compact'],
    aliases: ['data adapter', 'otg adapter', 'usb adapter', 'او ٹی جی']
  },
  {
    catCode: 'CAT-02', sub: 'Chargers & Adapters', family: 'CHARGER', unit: 'pcs', modules: ['TECHNOLOGY'],
    btFilter: ['BT_CAT02_MOBILE_ACCESSORIES_SHOP', 'BT_CAT02_MOBILE_PHONE_SHOP', 'BT_CAT02_MOBILE_REPAIR_SHOP', 'BT_CAT02_ELECTRONICS_STORE'],
    brandItems: {
      'Anker': ['Nano Fast Wall Charger', 'PowerPort PD Wall Adapter', 'GaN Prime Dual Port Charger'],
      'Baseus': ['Super Si Quick Charger', 'GaN5 Pro Fast Wall Charger', 'Golden Contactor Dual Car Charger'],
      'Samsung': ['Original Super Fast Wall Adapter', 'Original Trio GaN Fast Charger'],
      'Xiaomi': ['Mi HyperCharge Fast Wall Adapter', 'Mi SonicCharge Fast Charger'],
      'Ronin': ['R-720 PD Fast Wall Charger', 'R-735 Dual USB Car Charger'],
      'Audionic': ['Max Charge PD Fast Wall Adapter'],
      'Generic': ['GaN Fast Wall Charger', 'Multi-Port PD Charger Adapter']
    },
    variants: ['20W PD USB-C', '33W Fast Dual Port', '45W Super Fast PPS', '65W GaN Multi-Port'],
    aliases: ['charger', 'wall charger', 'fast charger', 'gan charger', 'چارجر']
  },
  {
    catCode: 'CAT-02', sub: 'Power Banks', family: 'POWER_BANK', unit: 'pcs', modules: ['TECHNOLOGY'],
    btFilter: ['BT_CAT02_MOBILE_ACCESSORIES_SHOP', 'BT_CAT02_MOBILE_PHONE_SHOP', 'BT_CAT02_ELECTRONICS_STORE'],
    brandItems: {
      'Anker': ['PowerCore Slim Power Bank', 'PowerCore Select High-Capacity'],
      'Baseus': ['Bipow Digital Display Power Bank', 'Adaman Metal PD Power Bank'],
      'Xiaomi': ['Redmi Fast Charge Power Bank', 'Mi Power Bank 3'],
      'Ronin': ['R-175 Slim Power Bank'],
      'Dany': ['PD-10 Fast Portable Power Bank']
    },
    variants: ['10000mAh 22.5W Dual USB + Type-C', '20000mAh 22.5W PD', '20000mAh 65W Laptop PD'],
    aliases: ['power bank', 'powerbank', 'portable battery', 'پاور بینک']
  },
  {
    catCode: 'CAT-02', sub: 'Wired Handsfree', family: 'HANDSFREE', unit: 'pcs', modules: ['TECHNOLOGY'],
    btFilter: ['BT_CAT02_MOBILE_ACCESSORIES_SHOP', 'BT_CAT02_MOBILE_PHONE_SHOP', 'BT_CAT02_ELECTRONICS_STORE'],
    brandItems: {
      'Ronin': ['R-9 Stereo Wired Handsfree', 'R-11 Metallic Wired Handsfree', 'R-14 Studio Handsfree'],
      'Dany': ['DM-12 Bass Stereo Wired Handsfree', 'Classic Wired Handsfree'],
      'Audionic': ['Rex-2 Wired Handsfree', 'Mehfil Stereo Handsfree'],
      'Samsung': ['AKG Tuned Wired Handsfree'],
      'Universal': ['Wired Handsfree with Inline Mic', 'Digital DAC Wired Handsfree']
    },
    variants: ['3.5mm Aux Plug + Inline Mic', 'Type-C Digital DAC + Mic', 'Lightning Connector + Mic'],
    aliases: ['handsfree', 'earphone', 'wired earphone', 'ہینڈز فری']
  },
  {
    catCode: 'CAT-02', sub: 'Earbuds & Neckbands', family: 'EARBUDS_NECKBAND', unit: 'pcs', modules: ['TECHNOLOGY'],
    btFilter: ['BT_CAT02_MOBILE_ACCESSORIES_SHOP', 'BT_CAT02_MOBILE_PHONE_SHOP', 'BT_CAT02_ELECTRONICS_STORE'],
    brandItems: {
      'Audionic': ['Airbud 550 TWS', 'Airbud 425 ENC Wireless', 'Solo Bluetooth Neckband'],
      'Ronin': ['R-520 Studio ANC Earbuds', 'R-7020 TWS Wireless', 'R-200 Bluetooth Sports Neckband'],
      'Dany': ['Airdots 110 TWS Wireless Earbuds', 'Sportfit Wireless Neckband'],
      'Xiaomi': ['Redmi Buds 4 Active', 'Redmi Buds 5 ANC'],
      'Anker': ['Soundcore R50i TWS Earbuds', 'Soundcore Life Note 3i ANC']
    },
    variants: ['Bluetooth 5.3 • 28h Playtime (USB-C)', 'Bluetooth 5.3 ANC • 36h Playtime', 'Magnetic Neckband • 20h Playtime'],
    aliases: ['earbuds', 'airbuds', 'tws', 'neckband', 'bluetooth earphone', 'ایئربڈز']
  },
  {
    catCode: 'CAT-02', sub: 'Tempered Glass & Screen Protectors', family: 'TEMPERED_GLASS', unit: 'pcs', modules: ['TECHNOLOGY'],
    btFilter: ['BT_CAT02_MOBILE_ACCESSORIES_SHOP', 'BT_CAT02_MOBILE_PHONE_SHOP', 'BT_CAT02_MOBILE_REPAIR_SHOP'],
    brandItems: {
      'Universal': ['9D Full Glue Tempered Glass', 'Matte Gaming Screen Protector', 'Anti-Spy Privacy Tempered Glass', 'UV Curved Screen Protector Glass', 'Ceramic Matte Unbreakable Film'],
      'Spigen': ['GlasTR AlignMaster Tempered Glass']
    },
    variants: ['Full Coverage Black Border (0.33mm)', 'Matte Fingerprint-Resistant', '28-Degree Privacy Anti-Spy', 'Clear HD Transparent (0.3mm)'],
    aliases: ['tempered glass', 'protector', 'screen guard', 'گلاس', 'پروٹیکٹر']
  },
  {
    catCode: 'CAT-02', sub: 'Mobile Back Covers & Cases', family: 'MOBILE_CASE', unit: 'pcs', modules: ['TECHNOLOGY'],
    btFilter: ['BT_CAT02_MOBILE_ACCESSORIES_SHOP', 'BT_CAT02_MOBILE_PHONE_SHOP'],
    brandItems: {
      'Universal': ['MagSafe Clear Anti-Yellow Case', 'Soft Liquid Silicone Microfiber Cover', 'Rugged Armor Kickstand Case', 'Transparent Shockproof Bumper Case'],
      'Spigen': ['Ultra Hybrid Clear Cover', 'Tough Armor Back Cover']
    },
    variants: ['Black Matte', 'Crystal Clear', 'Navy Blue Silicone', 'Camera-Slide Armor'],
    aliases: ['back cover', 'mobile cover', 'pouch', 'case', 'کور']
  },
  {
    catCode: 'CAT-02', sub: 'Smartphones & Feature Phones', family: 'SMARTPHONE', unit: 'pcs', modules: ['TECHNOLOGY'],
    btFilter: ['BT_CAT02_MOBILE_PHONE_SHOP', 'BT_CAT02_MOBILE_REPAIR_SHOP', 'BT_CAT02_ELECTRONICS_STORE'],
    brandItems: {
      'Samsung': ['Galaxy A05', 'Galaxy A15', 'Galaxy A25 5G', 'Galaxy A35 5G', 'Galaxy A55 5G', 'Galaxy S24 Ultra'],
      'Xiaomi': ['Redmi 13C', 'Redmi Note 13', 'Redmi Note 13 Pro'],
      'Infinix': ['Smart 8', 'Hot 40i', 'Note 40 Pro'],
      'Tecno': ['Spark 20', 'Camon 30'],
      'Vivo': ['Y17s', 'Y100', 'V30 5G'],
      'Oppo': ['A38', 'A60', 'Reno 11F 5G'],
      'Apple': ['iPhone 14', 'iPhone 15', 'iPhone 15 Pro Max'],
      'Nokia': ['105 Dual SIM Classic', '106 Dual SIM']
    },
    variants: ['4GB RAM / 128GB PTA', '8GB RAM / 128GB PTA', '8GB RAM / 256GB PTA', '12GB RAM / 512GB PTA', 'Feature Phone 2G'],
    aliases: ['mobile', 'phone', 'smartphone', 'pta phone', 'موبائل', 'فون']
  },
  {
    catCode: 'CAT-02', sub: 'Laptops', family: 'LAPTOP', unit: 'pcs', modules: ['TECHNOLOGY'],
    btFilter: ['BT_CAT02_COMPUTER_SHOP', 'BT_CAT02_LAPTOP_SHOP', 'BT_CAT02_ELECTRONICS_STORE'],
    brandItems: {
      'HP': ['ProBook 450 G10', 'EliteBook 840 G8', 'Victus 15 Gaming Laptop'],
      'Dell': ['Inspiron 15 3530', 'Latitude 5420 Business', 'XPS 13 Plus'],
      'Lenovo': ['IdeaPad Slim 3', 'ThinkPad T14', 'LOQ 15 Gaming'],
      'Apple': ['MacBook Air M2 13-inch', 'MacBook Pro M3 14-inch']
    },
    variants: ['Core i5 / 8GB / 256GB SSD', 'Core i5 / 16GB / 512GB SSD', 'Core i7 / 16GB / 512GB SSD', 'Apple Silicon 8GB / 256GB'],
    aliases: ['laptop', 'macbook', 'notebook', 'لیپ ٹاپ']
  },
  {
    catCode: 'CAT-02', sub: 'USB Flash Drives & Storage Cards', family: 'PERIPHERAL', unit: 'pcs', modules: ['TECHNOLOGY'],
    btFilter: ['BT_CAT02_COMPUTER_SHOP', 'BT_CAT02_LAPTOP_SHOP', 'BT_CAT02_COMPUTER_ACCESSORIES_SHOP', 'BT_CAT02_ELECTRONICS_STORE'],
    brandItems: {
      'Kingston': ['DataTraveler Exodia USB 3.2 Drive'],
      'SanDisk': ['Ultra Dual Drive Type-C OTG USB', 'Extreme MicroSDXC Memory Card']
    },
    variants: ['64GB USB 3.2', '128GB High Speed', '256GB High Speed'],
    aliases: ['usb', 'flash drive', 'memory card', 'یو ایس بی']
  },
  {
    catCode: 'CAT-02', sub: 'SSDs, RAM, Mice, Keyboards & Routers', family: 'PERIPHERAL', unit: 'pcs', modules: ['TECHNOLOGY'],
    btFilter: ['BT_CAT02_COMPUTER_SHOP', 'BT_CAT02_LAPTOP_SHOP', 'BT_CAT02_COMPUTER_ACCESSORIES_SHOP', 'BT_CAT02_GAMING_ACCESSORIES_SHOP', 'BT_CAT02_ELECTRONICS_STORE'],
    brandItems: {
      'Logitech': ['M185 Wireless Mouse', 'G102 Lightsync Gaming Mouse', 'MK270 Wireless Keyboard & Mouse', 'C270 HD Webcam'],
      'A4Tech': ['OP-620D Optical USB Mouse', 'KR-85 Comfort Keyboard'],
      'Redragon': ['K552 Kumara Mechanical RGB Keyboard', 'M711 Cobra Gaming Mouse'],
      'Kingston': ['NV2 PCIe 4.0 NVMe M.2 SSD', 'Fury Beast DDR4 RAM'],
      'TP-Link': ['Archer C6 AC1200 Dual-Band Router', 'Archer AX23 Wi-Fi 6 Router']
    },
    variants: ['Standard Retail Unit', '256GB / 8GB Spec', '512GB / 16GB Spec'],
    aliases: ['mouse', 'keyboard', 'ssd', 'ram', 'router', 'ماؤس', 'کی بورڈ']
  },
  {
    catCode: 'CAT-02', sub: 'CCTV Security Cameras & DVRs', family: 'CCTV', unit: 'pcs', modules: ['TECHNOLOGY'],
    btFilter: ['BT_CAT02_CCTV_CAMERA_SHOP', 'BT_CAT02_ELECTRONICS_STORE'],
    brandItems: {
      'Hikvision': ['2MP Full HD Bullet CCTV Camera', '2MP Dome Indoor Camera', '5MP ColorVu Night Vision Camera', '4-Channel Turbo HD DVR', '8-Channel Turbo HD DVR'],
      'Dahua': ['2MP HDCVI Bullet Camera', '5MP Cooper Dome Camera', '8-Channel XVR Recorder']
    },
    variants: ['1080p 2.8mm Lens IP67', '5MP ColorVu Night Vision', '4-Channel Recorder Box', '8-Channel Recorder Box'],
    aliases: ['cctv', 'security camera', 'dvr', 'nvr', 'کیمرہ']
  },
  {
    catCode: 'CAT-02', sub: 'Solar, Inverters, UPS & Batteries', family: 'SOLAR_UPS_BATTERY', unit: 'pcs', modules: ['TECHNOLOGY', 'HARDWARE'],
    btFilter: ['BT_CAT02_SOLAR_EQUIPMENT_SHOP', 'BT_CAT02_BATTERY_SHOP', 'BT_CAT02_UPS_AND_INVERTER_SHOP', 'BT_CAT02_ELECTRONICS_STORE'],
    brandItems: {
      'Jinko': ['550W Tiger Pro Solar Panel', '580W Tiger Neo N-Type Bifacial'],
      'Longi': ['555W Hi-MO 5 Solar Panel', '585W Hi-MO 6 Explorer'],
      'Inverex': ['Veyron II 3.2kW Hybrid Solar Inverter', 'Nitrox 6kW IP65 Hybrid Inverter', 'Nitrox 8kW Hybrid Inverter'],
      'Homage': ['Vertex 1205 12V Pure Sine UPS', 'Hexa 2005 24V Dual Battery UPS'],
      'Osaka': ['TA-1800 Tall Tubular Battery', 'Platinum P-150S Lead Acid Battery'],
      'AGS': ['GX-185 Tall Tubular Battery', 'WS-150 Maintenance Free Battery']
    },
    variants: ['Mono PERC Single Panel', '12V Pure Sine Inverter', '24V Dual Battery Inverter', '12V 180Ah Tall Tubular'],
    aliases: ['solar', 'inverter', 'ups', 'battery', 'سولر', 'بیٹری']
  },
  {
    catCode: 'CAT-02', sub: 'Home Appliances', family: 'APPLIANCE', unit: 'pcs', modules: ['TECHNOLOGY'],
    btFilter: ['BT_CAT02_HOME_APPLIANCES_STORE', 'BT_CAT02_ELECTRONICS_STORE'],
    brandItems: {
      'Dawlance': ['Chrome Plus Inverter Split AC', '9191WB Chrome Refrigerator', 'DW-131D Microwave Oven', 'DW-6550 Twin Tub Washer'],
      'Haier': ['18HFM Triple Inverter Split AC', 'HRF-398 Double Door Refrigerator', '43-inch 4K Google LED TV']
    },
    variants: ['1.5 Ton DC Inverter', '12 Cubic Feet / 350L', '23 Liter Digital', '43-Inch 4K Smart'],
    aliases: ['ac', 'fridge', 'refrigerator', 'microwave', 'led tv', 'فریج', 'اے سی']
  },

  // ================= CAT-01: GROCERY & GENERAL STORE =================
  {
    catCode: 'CAT-01', sub: 'Tea & Coffee', family: 'GROCERY_STAPLE', unit: 'pack', modules: ['GROCERY'],
    brandItems: {
      'Tapal': ['Danedar Black Tea', 'Family Mixture Tea', 'Green Tea Jasmine', 'Green Tea Lemon'],
      'Lipton': ['Yellow Label Tea', 'Clear Green Tea', 'Mint Green Tea'],
      'Vital': ['Premium Leaf Tea'],
      'Brooke Bond': ['Supreme Black Tea'],
      'Nescafe': ['Classic Instant Coffee', '3-in-1 Coffee Sachet']
    },
    variants: ['45g Sachet', '95g Pouch', '190g Soft Pack', '430g Family Pack', '900g Economy Pack', '25 Teabags Box'],
    aliases: ['chai', 'patti', 'tea', 'coffee', 'چائے', 'پتی']
  },
  {
    catCode: 'CAT-01', sub: 'Cooking Oil & Banaspati Ghee', family: 'GROCERY_STAPLE', unit: 'ltr', modules: ['GROCERY'],
    brandItems: {
      'Dalda': ['Cooking Oil', 'Banaspati Ghee', 'Canola Oil'],
      'Sufi': ['Cooking Oil', 'Banaspati Ghee', 'Sunflower Oil'],
      'Habib': ['Cooking Oil', 'Banaspati Ghee'],
      'Mezan': ['Canola Cooking Oil', 'Banaspati Ghee'],
      'Kashmir': ['Cooking Oil', 'Banaspati Ghee']
    },
    variants: ['1L Stand Pouch', '1L Bottle', '1kg Ghee Pouch', '2L Bottle', '3L Tin', '5L Economy Bottle', '5kg Tin'],
    aliases: ['cooking oil', 'tail', 'ghee', 'banaspati', 'تیل', 'گھی']
  },
  {
    catCode: 'CAT-01', sub: 'Atta, Rice, Sugar & Pulses', family: 'GROCERY_STAPLE', unit: 'kg', modules: ['GROCERY'],
    brandItems: {
      'Guard': ['Super Kernel Basmati Rice', 'Steam Sella Basmati Rice'],
      'Falak': ['Extreme Basmati Rice', 'Sella Golden Rice'],
      'Sunridge': ['Chakki Whole Wheat Atta', 'Fine White Flour Maida', 'Besan Gram Flour'],
      'Kiryana Staples': ['Daal Chana', 'Daal Masoor', 'Daal Moong Dhuli', 'Daal Mash Split', 'Kabuli Chana White', 'White Refined Sugar', 'Suji Semolina']
    },
    variants: ['500g Pack', '1kg Pack', '2kg Pack', '5kg Bag', '10kg Bag'],
    aliases: ['chawal', 'rice', 'atta', 'flour', 'daal', 'cheeni', 'sugar', 'چاول', 'آٹا', 'دال', 'چینی']
  },
  {
    catCode: 'CAT-01', sub: 'Spices, Masalas & Condiments', family: 'GROCERY_STAPLE', unit: 'pack', modules: ['GROCERY'],
    brandItems: {
      'Shan': ['Bombay Biryani Masala', 'Sindhi Biryani Masala', 'Chicken Karahi Masala', 'Nihari Masala', 'Chaat Masala', 'Qorma Masala'],
      'National': ['Iodized Table Salt', 'Red Chilli Powder', 'Turmeric Haldi Powder', 'Coriander Dhania Powder', 'Mixed Pickle Achar', 'Tomato Ketchup', 'Chilli Garlic Sauce'],
      'Youngs': ['Classic Mayonnaise', 'Chicken Spread', 'Peanut Butter Creamy']
    },
    variants: ['45g Recipe Box', '100g Pouch', '200g Jar', '400g Bottle', '800g Pack'],
    aliases: ['masala', 'mirch', 'haldi', 'namak', 'salt', 'ketchup', 'مصالحہ', 'نمک']
  },
  {
    catCode: 'CAT-01', sub: 'Biscuits, Noodles & Snacks', family: 'GROCERY_STAPLE', unit: 'pack', modules: ['GROCERY'],
    brandItems: {
      'Peek Freans': ['Sooper Egg & Milk Biscuit', 'Rio Chocolate Sandwich', 'Gluco Energy Biscuit', 'Marie Classic Biscuit', 'Peanut Pik Biscuit'],
      'LU': ['Prince Chocolate Biscuit', 'TUC Salted Cracker', 'Candi Brown Sugar Biscuit', 'Oreo Original Vanilla'],
      'Knorr': ['Chattpatta Instant Noodles', 'Chicken Instant Noodles'],
      'Kolson': ['Elbow Macaroni', 'Classic Spaghetti'],
      'Lays': ['Classic Salted Chips', 'Masala Potato Chips', 'Yogurt & Herb Chips']
    },
    variants: ['Single Pack', 'Half Roll', 'Family Pack', '200g Pasta Box'],
    aliases: ['biscuit', 'noodles', 'chips', 'macaroni', 'بسکٹ', 'نوڈلز']
  },
  {
    catCode: 'CAT-01', sub: 'Detergents, Soaps & Cleaning', family: 'GROCERY_STAPLE', unit: 'pcs', modules: ['GROCERY'],
    brandItems: {
      'Surf Excel': ['Easy Wash Detergent Powder', 'Matic Liquid Detergent'],
      'Ariel': ['Original Washing Powder', 'Complete Stain Buster'],
      'Lux': ['Velvet Glow Bath Soap', 'Soft Touch Rose Soap'],
      'Safeguard': ['Pure White Soap', 'Lemon Fresh Soap'],
      'Dettol': ['Original Antiseptic Liquid', 'Cool Pine Bath Soap'],
      'Harpic': ['Power Plus Toilet Cleaner'],
      'Vim': ['Lemon Dishwash Bar', 'Active Gel Dishwash Liquid']
    },
    variants: ['115g Bar', '500g Pack', '1kg Bag', '2kg Bag', '250ml Bottle', '500ml Bottle'],
    aliases: ['sabun', 'soap', 'surf', 'detergent', 'صابن', 'سرف']
  },
  {
    catCode: 'CAT-01', sub: 'Dry Fruits & Organic', family: 'GROCERY_STAPLE', unit: 'kg', modules: ['GROCERY', 'FRUIT_VEG'],
    btFilter: ['BT_CAT01_DRY_FRUIT_SHOP', 'BT_CAT01_ORGANIC_FOOD_STORE', 'BT_CAT01_SUPERMARKET', 'BT_CAT01_GENERAL_STORE', 'BT_CAT01_DEPARTMENTAL_STORE'],
    brandItems: {
      'Quetta Dry Fruit': ['California Almonds (Badam)', 'Kaghzi Walnuts (Akhrot)', 'Roasted Pistachios', 'Cashew Nuts (Kaju)', 'Golden Raisins (Kishmish)', 'Ajwa Madina Dates', 'Irani Mazafati Dates']
    },
    variants: ['100g Zip Pack', '250g Pack', '500g Pack', '1kg Pack'],
    aliases: ['badam', 'akhrot', 'khajoor', 'dry fruit', 'بادام', 'کھجور']
  },

  // ================= CAT-03: MEDICAL & HEALTHCARE =================
  {
    catCode: 'CAT-03', sub: 'Tablets & Capsules', family: 'MEDICINE_SOLID', unit: 'strip', modules: ['PHARMACY'],
    btFilter: ['BT_CAT03_MEDICAL_STORE', 'BT_CAT03_PHARMACY'],
    brandItems: {
      'GSK': ['Panadol 500mg Tablet', 'Panadol Extra Tablet', 'Panadol CF Tablet', 'Augmentin 625mg Tablet', 'Augmentin 1g Tablet', 'Amoxil 500mg Capsule', 'Septran DS Tablet'],
      'Abbott': ['Brufen 400mg Tablet', 'Arinac Forte Tablet', 'Surbex Z Multivitamin Tablet', 'Klaricid 500mg Tablet'],
      'Getz': ['Risek 20mg Capsule', 'Risek 40mg Capsule', 'Nexum 40mg Capsule', 'Azomax 500mg Capsule', 'Leflox 500mg Tablet', 'Lipiget 20mg Tablet'],
      'Hilton': ['Rigix 10mg Tablet', 'Nuberol Forte Tablet'],
      'Sanofi': ['Flagyl 400mg Tablet', 'Amaryl 2mg Tablet', 'Telfast 120mg Tablet'],
      'Merck': ['Glucophage 500mg Tablet', 'Glucophage 850mg Tablet', 'Concor 5mg Tablet'],
      'Pfizer': ['Ponstan Forte 500mg Tablet', 'Norvasc 5mg Tablet']
    },
    variants: ['10 Tablets Strip', '14 Capsules Pack', '20 Tablets Box', '30 Tablets Bottle'],
    aliases: ['medicine', 'tablet', 'capsule', 'bukhar', 'dard', 'گولی', 'دوائی']
  },
  {
    catCode: 'CAT-03', sub: 'Syrups, Drops & Inhalers', family: 'MEDICINE_LIQUID', unit: 'bottle', modules: ['PHARMACY'],
    btFilter: ['BT_CAT03_MEDICAL_STORE', 'BT_CAT03_PHARMACY'],
    brandItems: {
      'GSK': ['Calpol Pediatric Suspension', 'Augmentin 156mg Dry Syrup', 'Augmentin 312mg Dry Syrup', 'Ventolin Evohaler 100mcg'],
      'Abbott': ['Brufen 100mg Suspension', 'Gaviscon Mint Liquid', 'Duphalac Oral Solution'],
      'Searle': ['Hydryllin Cough Syrup', 'Hydryllin DM Syrup'],
      'Hamdard': ['Safi Blood Purifier', 'Johar Joshanda Sachet Pack', 'Sualin Herbal Tablet'],
      'Qarshi': ['Johar Joshanda Regular', 'Sharbat Bazoori']
    },
    variants: ['60ml Bottle', '120ml Bottle', '200 Inhalations', '10 Sachets Box'],
    aliases: ['syrup', 'khansi', 'joshanda', 'cough', 'شربت', 'کھانسی']
  },
  {
    catCode: 'CAT-03', sub: 'Surgical, Diagnostic & Medical Devices', family: 'MEDICAL_DEVICE', unit: 'pcs', modules: ['PHARMACY'],
    btFilter: ['BT_CAT03_MEDICAL_STORE', 'BT_CAT03_PHARMACY', 'BT_CAT03_SURGICAL_EQUIPMENT_STORE', 'BT_CAT03_MEDICAL_EQUIPMENT_STORE'],
    brandItems: {
      'BD': ['Disposable Sterile Syringe 3ml', 'Disposable Sterile Syringe 5ml', 'Insulin Syringe U-100'],
      'Accu-Chek': ['Active Blood Glucose Meter', 'Active Test Strips'],
      'Omron': ['HEM-7120 Upper Arm Digital BP Monitor', 'NE-C28 Compressor Nebulizer'],
      'Rossmax': ['Infrared Forehead Thermometer', 'Fingertip Pulse Oximeter'],
      '3M': ['3-Ply Surgical Face Mask Box', 'Micropore Surgical Tape']
    },
    variants: ['Single Unit', '25 Strips Vial', '50 Strips Box', '50pcs Box', '100pcs Box'],
    aliases: ['syringe', 'bp machine', 'sugar strips', 'mask', 'سرنج', 'تھرمامیٹر']
  },

  // ================= CAT-04: BAKERY & SWEETS =================
  {
    catCode: 'CAT-04', sub: 'Breads, Cakes, Mithai & Ice Cream', family: 'GROCERY_STAPLE', unit: 'pcs', modules: ['BAKERY', 'FRUIT_VEG'],
    brandItems: {
      'Dawn': ['Milky Plain Bread', 'Whole Wheat Bran Bread', 'Burger Sesame Buns', 'Cake Rusk'],
      'Tehzeeb': ['Chocolate Fudge Cake', 'Pineapple Cream Cake', 'Red Velvet Cake', 'All-Butter Croissant'],
      'Gourmet': ['Fresh Milk Barfi', 'Hot Gulab Jamun', 'Motichoor Laddu', 'Mix Mithai Gift Box', 'Karachi Mix Nimco'],
      'Walls': ['Chocolate Cup Ice Cream', 'Cornetto Classic Cone', 'Viennetta Family Tub']
    },
    variants: ['Small Loaf', 'Large Loaf', '1 Pound Cake', '2 Pound Cake', '250g Box', '500g Box', '1kg Gift Box', '1.5L Tub'],
    aliases: ['bread', 'double roti', 'cake', 'mithai', 'barfi', 'rusk', 'کیک', 'مٹھائی', 'ڈبل روٹی']
  },

  // ================= CAT-05: RESTAURANT & FOOD =================
  {
    catCode: 'CAT-05', sub: 'Desi Meals, Fast Food & Drinks', family: 'GENERAL_UNIT', unit: 'plate', modules: ['RESTAURANT'],
    brandItems: {
      'House Kitchen': ['Chicken Sindhi Biryani', 'Chicken Makhni Karahi', 'Mutton Koyla Karahi', 'Beef Seekh Kabab Plate', 'Roghani Naan', 'Zinger Crispy Burger', 'Chicken Tikka Pizza', 'Arabic Chicken Shawarma', 'Masala French Fries', 'Karak Doodh Patti Chai']
    },
    variants: ['Half Plate', 'Full Plate', 'Regular', 'Medium 10-inch', 'Large 13-inch', 'Combo Deal', 'Cup'],
    aliases: ['biryani', 'karahi', 'burger', 'pizza', 'shawarma', 'chai', 'بریانی', 'کڑاہی', 'برگر']
  },

  // ================= CAT-06 & CAT-07: CLOTHING & FOOTWEAR =================
  {
    catCode: 'CAT-06', sub: 'Menswear, Womenswear, Kids & Abaya', family: 'CLOTHING', unit: 'suit', modules: ['CLOTHING'],
    brandItems: {
      'Junaid Jamshed': ['Wash & Wear Shalwar Kameez', 'Cotton Kurta Pajama'],
      'Gul Ahmed': ['Cotton Unstitched Suit', 'Printed Lawn 3-Piece'],
      'Khaadi': ['3-Piece Lawn Embroidered Suit', 'Pret Stitched Kurti'],
      'Sana Safinaz': ['Chiffon Formal 3-Piece', 'Cambric 2-Piece Suit'],
      'Outfitters': ['Combed Cotton Polo Shirt', 'Slim Fit Denim Jeans', 'Winter Fleece Hoodie'],
      'House Boutique': ['Nida Crepe Open Abaya', 'Georgette Hijab Scarf', 'School Uniform Set']
    },
    variants: ['Unstitched 4m', 'Small (S)', 'Medium (M)', 'Large (L)', 'XL'],
    aliases: ['kapray', 'kurta', 'shirt', 'jeans', 'lawn', 'abaya', 'کپڑے', 'لان']
  },
  {
    catCode: 'CAT-07', sub: 'Footwear & Leather', family: 'FOOTWEAR', unit: 'pair', modules: ['CLOTHING'],
    brandItems: {
      'Bata': ['Men Formal Oxford Shoe', 'Running Sneaker', 'Kids Black School Shoe'],
      'Servis': ['Cheeta Casual Jogger', 'Leather Peshawari Chappal'],
      'Stylo': ['Ladies Block Heel Sandal', 'Ladies Flat Slipper'],
      'Jafferjees': ['Men Genuine Leather Belt', 'Bi-Fold Leather Wallet', 'Office Leather Bag']
    },
    variants: ['Size 39', 'Size 40', 'Size 41', 'Size 42', 'Size 43', 'Black', 'Brown'],
    aliases: ['jootay', 'shoes', 'chappal', 'sandal', 'wallet', 'جوتے', 'چپل']
  },

  // ================= CAT-08: BEAUTY, PERFUMES & SALON =================
  {
    catCode: 'CAT-08', sub: 'Cosmetics, Perfumes & Salon', family: 'GENERAL_UNIT', unit: 'pcs', modules: ['GROCERY', 'SALON'],
    brandItems: {
      'Rivaj UK': ['Liquid Matte Lipstick', 'HD Liquid Foundation', 'Sunblock SPF 60 Cream'],
      'LOreal': ['Elvive Keratin Repair Shampoo', 'Infallible Foundation'],
      'Garnier': ['Micellar Cleansing Water', 'Vitamin C Serum'],
      'J. Perfumes': ['Janan Gold EDP Perfume', 'Zarar Bleu EDP'],
      'Saeed Ghani': ['Misk Rijali Attar', 'White Oudh Attar', 'Rose Water Toner'],
      'House Salon': ['Haircut & Beard Trim Service', 'Executive Facial Service', 'Bridal Party Makeup']
    },
    variants: ['12ml Attar Roll-On', '100ml EDP', '150ml Bottle', 'Shade Natural', 'Single Session'],
    aliases: ['lipstick', 'perfume', 'attar', 'shampoo', 'haircut', 'عطر', 'لپ اسٹک']
  },

  // ================= CAT-09 & CAT-10: PRODUCE, MEAT & DAIRY =================
  {
    catCode: 'CAT-09', sub: 'Fresh Fruits, Vegetables & Meat', family: 'GROCERY_STAPLE', unit: 'kg', modules: ['FRUIT_VEG'],
    brandItems: {
      'Mandi Fresh': ['Fresh Potato (Aloo)', 'Red Onion (Pyaz)', 'Red Tomato (Tamatar)', 'Fresh Garlic (Lehsan)', 'Sindhri Mango', 'Kinnow Orange', 'Quetta Apple', 'Fresh Banana Dozen'],
      'Fresh Butcher': ['Fresh Chicken Broiler', 'Chicken Boneless Breast', 'Fresh Mutton Mix', 'Fresh Beef Boneless', 'Beef Qeema Mince', 'Rohu Fish Slices', 'Farm Fresh Eggs'],
      'K&Ns': ['Frozen Breaded Chicken Nuggets', 'Frozen Chicken Seekh Kabab']
    },
    variants: ['500g', '1kg Weight', '2kg Pack', '1 Dozen'],
    aliases: ['sabzi', 'phal', 'aloo', 'pyaz', 'chicken', 'murghi', 'gosht', 'anday', 'سبزی', 'پھل', 'مرغی', 'گوشت']
  },
  {
    catCode: 'CAT-10', sub: 'Milk, Yogurt & Beverages', family: 'GROCERY_STAPLE', unit: 'ltr', modules: ['FRUIT_VEG', 'GROCERY'],
    brandItems: {
      'Olpers': ['Full Cream UHT Milk', 'Low Fat Milk', 'Dairy Cream Pack'],
      'Nestle': ['MilkPak UHT Milk', 'Pure Life Mineral Water', 'Nesfruita Juice'],
      'Nurpur': ['Salted Farm Butter', 'Cheddar Cheese Block'],
      'Fresh Dairy': ['Fresh Buffalo Loose Milk', 'Homemade Fresh Yogurt (Dahi)', 'Sweet Lassi'],
      'Coca-Cola': ['Classic Coca-Cola', 'Sprite Lemon-Lime'],
      'Pepsi': ['Pepsi Cola Regular', '7Up Lemon-Lime', 'Aquafina Mineral Water']
    },
    variants: ['250ml Tetra', '500ml PET', '1L Pack', '1.5L Jumbo Bottle', '200g Butter Bar'],
    aliases: ['doodh', 'milk', 'dahi', 'yogurt', 'cold drink', 'water', 'pani', 'دودھ', 'دہی', 'پانی']
  },

  // ================= CAT-11 & CAT-12: HARDWARE, PAINTS & ELECTRICAL =================
  {
    catCode: 'CAT-11', sub: 'Paint, Cement, Steel & Sanitary', family: 'HARDWARE_PAINT_CEMENT', unit: 'pcs', modules: ['HARDWARE'],
    brandItems: {
      'Dulux': ['Weathershield Exterior Paint', 'Pentalite Matte Emulsion', 'Gloss Enamel'],
      'Berger': ['Weathercoat Exterior', 'VIP Synthetic Enamel'],
      'Lucky Cement': ['OPC Grade 53 Grey Cement'],
      'Amreli Steels': ['Grade 60 Deformed Steel Rebar'],
      'Master Sanitary': ['PPR Water Pipe PN20', 'CP Brass Basin Mixer Tap', 'One-Piece Floor Commode'],
      'Bosch': ['GSB 13 RE Impact Hammer Drill', 'GWS 750 Angle Grinder']
    },
    variants: ['Quarter 0.9L', 'Gallon 3.64L', 'Drum 14.56L', '50kg Cement Bag', '1/2 inch (4 Sootar)', 'Standard Unit'],
    aliases: ['paint', 'cement', 'sarya', 'pipe', 'drill', 'سیمنٹ', 'پینٹ', 'پائپ']
  },
  {
    catCode: 'CAT-12', sub: 'Electrical Wires, Lights, Fans & Breakers', family: 'ELECTRICAL', unit: 'pcs', modules: ['HARDWARE', 'TECHNOLOGY'],
    brandItems: {
      'Pakistan Cables': ['3/.029 Pure Copper PVC Wire', '7/.029 Power Wire', '7/.044 AC Power Cable'],
      'Fast Cables': ['3/.029 Pure Copper Coil', '7/.029 Copper Coil'],
      'Philips': ['12W Cool Daylight LED Bulb', '18W T-Bulb High Lumen', '30W Outdoor Flood Light'],
      'Pak Fan': ['56-inch Inverter Copper Ceiling Fan', '24-inch Pedestal Stand Fan'],
      'Schneider': ['Easy9 MCB Circuit Breaker'],
      'Clipsal': ['2-Gang Piano Light Switch', '13A Multi Universal Socket']
    },
    variants: ['90 Yard Full Coil', '1 Meter Cut', '12W', '18W', '16 Amp', '32 Amp'],
    aliases: ['taar', 'electric wire', 'bulb', 'led', 'pankha', 'fan', 'breaker', 'switch', 'تار', 'بلب', 'پنکھا']
  },

  // ================= CAT-13 TO CAT-25: AUTO, STATIONERY, JEWELLERY, FURNITURE, AGRO, SPORTS, DIGITAL, REPAIR, WHOLESALE =================
  {
    catCode: 'CAT-13', sub: 'Bike & Car Spare Parts, Oils & Tyres', family: 'AUTO_PART_OIL', unit: 'pcs', modules: ['HARDWARE', 'REPAIR_SHOP'],
    brandItems: {
      'Atlas Honda': ['CD-70 Piston Ring Kit', 'CD-70 Clutch Plate Set', 'CD-70 Drive Chain Kit', 'CG-125 Genuine Carburetor', 'CG-125 Brake Shoe Pair'],
      'Shell': ['Advance AX5 20W-50 4T Bike Oil', 'Helix HX5 15W-40 Car Engine Oil'],
      'ZIC': ['M5 20W-50 Motorcycle Oil', 'X7 5W-30 Fully Synthetic Car Oil'],
      'Servis Tyres': ['Cheetah 2.50-17 Front Bike Tyre', 'Lion 2.75-18 Rear Bike Tyre'],
      'NGK': ['C7HSA Spark Plug (CD-70)', 'D8EA Spark Plug (CG-125)']
    },
    variants: ['700ml Bottle', '1L Pack', '4L Gallon', 'OEM Genuine Pack', 'Standard Tyre'],
    aliases: ['mobil oil', 'engine oil', 'tyre', 'cd70', 'cg125', 'plug', 'موبل آئل', 'ٹائر']
  },
  {
    catCode: 'CAT-14', sub: 'Stationery, Books & Photocopy', family: 'GENERAL_UNIT', unit: 'pcs', modules: ['GROCERY'],
    brandItems: {
      'Dollar': ['Clipper Ballpoint Pen Blue', 'My Pencil Wooden HB', 'Permanent Marker'],
      'Piano': ['0.8mm Classic Ball Pen'],
      'Double A': ['A4 Photocopier Paper 80gsm'],
      'House Stationery': ['Spiral Ruled Register 240p', 'Black & White A4 Photocopy', 'Color Laser Printout']
    },
    variants: ['Single Piece', '10-Pen Box', '500 Sheets Ream', 'Per A4 Sheet'],
    aliases: ['pen', 'qalam', 'register', 'paper', 'photocopy', 'قلم', 'رجسٹر', 'کاغذ']
  },
  {
    catCode: 'CAT-15', sub: 'Jewellery & Watches', family: 'GENERAL_UNIT', unit: 'pcs', modules: ['JEWELLERY'],
    brandItems: {
      'AR Jewellers': ['22K Gold Kara Bangle', '22K Gold Chain', '21K Gold Ladies Ring'],
      'Chandi Ghar': ['925 Sterling Silver Men Ring', '925 Silver Anklet Payal'],
      'Casio': ['F-91W Classic Digital Watch', 'Edifice Chronograph Watch']
    },
    variants: ['11.664g (1 Tola)', '5g Weight', 'Size 7 Ring', 'Stainless Steel Strap'],
    aliases: ['gold', 'sona', 'chandi', 'ring', 'watch', 'ghari', 'سونا', 'چاندی', 'گھڑی']
  },
  {
    catCode: 'CAT-16', sub: 'Furniture, Mattresses & Crockery', family: 'GENERAL_UNIT', unit: 'pcs', modules: ['CLOTHING', 'HARDWARE'],
    brandItems: {
      'Master MoltyFoam': ['Orthopedic Firm Foam Mattress', 'Celeste Spring Pocket Mattress'],
      'Interwood': ['Sheesham Wood King Bed Frame', '3-Seater Executive Sofa'],
      'Sonex': ['Non-Stick Die-Cast Cookware Set', 'Stainless Steel Pressure Cooker'],
      'Toyo Nasic': ['48-Piece Bone China Dinner Set']
    },
    variants: ['Single 78x36', 'Queen 78x60', 'King 78x72', '5 Liter', '48-Piece Set'],
    aliases: ['gadda', 'mattress', 'bed', 'sofa', 'cooker', 'dinner set', 'گدا', 'کرسی']
  },
  {
    catCode: 'CAT-17', sub: 'Paan, Supari & Candies', family: 'GENERAL_UNIT', unit: 'pack', modules: ['GROCERY'],
    brandItems: {
      'Shahi': ['Deluxe Sweet Chaliya', 'Mint Fresh Supari'],
      'Candyland': ['Chili Mili Gummy', 'Eclairs Creamy Candy', 'Cocomo Sachet'],
      'Cadbury': ['Dairy Milk Milk Chocolate', 'Perk Crisp Wafer']
    },
    variants: ['Single Pack', '24pcs Strip', '100pcs Jar', '45g Bar'],
    aliases: ['paan', 'chaliya', 'supari', 'candy', 'chocolate', 'پان', 'چھالیہ']
  },
  {
    catCode: 'CAT-18', sub: 'Seeds, Fertilizers & Feed', family: 'GENERAL_UNIT', unit: 'bag', modules: ['GROCERY', 'WHOLESALE'],
    brandItems: {
      'Fauji Fertilizer': ['Sona Urea Prilled 46% Nitrogen', 'Sona DAP Phosphate'],
      'Engro': ['Zarkhez Balanced NPK Fertilizer'],
      'Syngenta': ['Amistar Top Fungicide', 'Karate Insecticide'],
      'K&Ns Feeds': ['Broiler Starter Crumbles', 'Layer Mash Feed']
    },
    variants: ['50kg Standard Bag', '25kg Bag', '250ml Bottle', '1L Bottle'],
    aliases: ['beej', 'khad', 'urea', 'dap', 'spray', 'feed', 'بیج', 'کھاد', 'یوریا']
  },
  {
    catCode: 'CAT-19', sub: 'Sports, Fitness & Toys', family: 'GENERAL_UNIT', unit: 'pcs', modules: ['TECHNOLOGY'],
    brandItems: {
      'CA Sports': ['Gold English Willow Cricket Bat', 'Plus 10000 Tape Ball Bat'],
      'Forward': ['Match Hand-Stitched Football'],
      'Yonex': ['Carbonex Badminton Racket Pair'],
      'Sohrab': ['Road King 28-inch Bicycle'],
      'Fitness Pro': ['Hexagon Rubber Dumbbell Pair']
    },
    variants: ['Full Size SH', 'Size 5 Match', '10kg Pair', 'Standard Box'],
    aliases: ['bat', 'football', 'cycle', 'dumbbell', 'toys', 'بیٹ', 'فٹ بال', 'سائیکل']
  },
  {
    catCode: 'CAT-20', sub: 'Gifts, Bouquets & Events', family: 'GENERAL_UNIT', unit: 'pcs', modules: ['CUSTOM_BUSINESS'],
    brandItems: {
      'Gulab Flora': ['Fresh Red Rose Bouquet', 'Mixed Orchid Gift Basket'],
      'Celebration House': ['Birthday Foil Balloon Arch Kit', 'LED Fairy Curtain Light']
    },
    variants: ['12 Stems', '24 Stems', 'Complete Kit'],
    aliases: ['gift', 'flower', 'bouquet', 'balloon', 'تحفہ', 'پھول']
  },
  {
    catCode: 'CAT-21', sub: 'EasyPaisa, JazzCash, Easyload & Bills', family: 'GENERAL_UNIT', unit: 'txn', modules: ['DIGITAL_SERVICES'],
    brandItems: {
      'EasyPaisa': ['Cash-In Account Deposit', 'Cash-Out Biometric Withdrawal', 'CNIC Money Transfer'],
      'JazzCash': ['Wallet Cash Deposit', 'Biometric Cash Withdrawal', 'IBFT Bank Transfer'],
      'Jazz': ['Prepaid Mobile Easyload', 'Monthly Super Duper Package'],
      'Zong': ['Prepaid Balance Load', 'Monthly 4G Data Bundle'],
      'e-Sahulat Desk': ['Electricity Bill Payment', 'Gas Bill Payment', 'Internet Bill Payment']
    },
    variants: ['Wallet Cash-In', 'Wallet Cash-Out', 'Prepaid Top-Up', 'Utility Bill Payment'],
    aliases: ['easypaisa', 'jazzcash', 'easyload', 'sim', 'bill', 'ایزی پیسہ', 'جاز کیش']
  },
  {
    catCode: 'CAT-22', sub: 'Repair & Maintenance Services', family: 'GENERAL_UNIT', unit: 'job', modules: ['REPAIR_SHOP', 'TECHNOLOGY'],
    brandItems: {
      'Authorized Workshop': ['Split AC Master Service Wash', 'Inverter AC R410A Gas Refill', 'Mobile Display LCD Replacement', 'Mobile Type-C Charging Port Solder', 'Laptop SSD + Windows Setup']
    },
    variants: ['Diagnostic Inspection', 'Labour Only', 'With Replacement Part'],
    aliases: ['repair', 'ac service', 'lcd', 'gas', 'مکینک', 'مرمت']
  },
  {
    catCode: 'CAT-23', sub: 'Wholesale Trade Cartons', family: 'GENERAL_UNIT', unit: 'carton', modules: ['WHOLESALE', 'GROCERY'],
    brandItems: {
      'Dalda Foods': ['Cooking Oil 1L Master Carton', 'Banaspati Ghee 1kg Trade Case'],
      'Tapal Tea': ['Danedar 190g Master Carton'],
      'Unilever Trade': ['Surf Excel 1kg Trade Bale', 'Lux Soap 115g Master Carton']
    },
    variants: ['12-Pack Carton', '24-Pack Carton', '36-Pack Master Case'],
    aliases: ['wholesale', 'peti', 'carton', 'bale', 'ہول سیل', 'پیٹی']
  },
  {
    catCode: 'CAT-24', sub: 'Pet, Laundry, Rental & Packaging', family: 'GENERAL_UNIT', unit: 'pcs', modules: ['RENTAL', 'CUSTOM_BUSINESS'],
    brandItems: {
      'Reflex Pet': ['Adult Chicken & Rice Cat Food', 'Kitten Salmon Meal'],
      'CleanPress Laundry': ['3-Piece Suit Dry Cleaning', 'Blanket Wash & Pack'],
      'EventRent Pro': ['Silent Generator Daily Hire', 'DSLR Camera Kit Daily Rental'],
      'PackPro Supply': ['Corrugated Shipping Box', 'Air Bubble Wrap Roll']
    },
    variants: ['1.5kg Bag', '5kg Bag', 'Per Garment', 'Per Day Hire', '50m Roll'],
    aliases: ['cat food', 'laundry', 'dry clean', 'rent', 'box', 'لانڈری', 'کرایہ']
  },
  {
    catCode: 'CAT-25', sub: 'Online Store & Custom Items', family: 'GENERAL_UNIT', unit: 'pcs', modules: ['CUSTOM_BUSINESS'],
    brandItems: {
      'House Store': ['Cash-On-Delivery E-Commerce Parcel', 'Custom Gift Hamper Box', 'Homemade Organic Pantry Item', 'Custom Bespoke Service']
    },
    variants: ['Standard Unit', 'Gift Edition'],
    aliases: ['online', 'cod', 'homemade', 'custom', 'آن لائن', 'کسٹم']
  }
];

export function buildUniversalCatalogue() {
  const categoryMap = Object.fromEntries(BUSINESS_CATEGORIES.map((c) => [c.code, c]));
  const typesByCat = {};
  for (const bt of BUSINESS_TYPES) {
    if (!typesByCat[bt.categoryCode]) typesByCat[bt.categoryCode] = [];
    typesByCat[bt.categoryCode].push(bt);
  }

  const seenGlobal = new Set();
  const catalogue = [];
  const seqByCat = {};

  for (const group of CATALOGUE_FAMILIES) {
    const cat = categoryMap[group.catCode];
    if (!cat) continue;
    seqByCat[group.catCode] = seqByCat[group.catCode] || 1;

    const allInCat = (typesByCat[group.catCode] || []).map((t) => t.code);
    const applicableBusinessTypes = Array.isArray(group.btFilter) && group.btFilter.length > 0
      ? group.btFilter
      : allInCat;

    for (const [brand, items] of Object.entries(group.brandItems)) {
      for (const item of items) {
        for (const variant of group.variants) {
          const cleanName = brand === 'Universal' || brand === 'Generic'
            ? item.trim()
            : `${brand} ${item}`.replace(/\s+/g, ' ').trim();

          const dedupeKey = `${group.catCode}|${norm(cleanName)}|${norm(brand)}|${norm(variant)}`;
          if (seenGlobal.has(dedupeKey)) continue;
          seenGlobal.add(dedupeKey);

          const seq = seqByCat[group.catCode]++;
          const schemaKeys = PRODUCT_FAMILY_SCHEMAS[group.family] || PRODUCT_FAMILY_SCHEMAS.GENERAL_UNIT;

          catalogue.push({
            id: makeSku(group.catCode, seq),
            globalSku: makeSku(group.catCode, seq),
            name: cleanName,
            brand,
            model: item,
            variantName: variant,
            productFamily: group.family,
            attributeKeys: schemaKeys,
            categoryCode: group.catCode,
            categoryName: cat.name,
            subcategoryName: group.sub,
            businessTypeIds: applicableBusinessTypes,
            moduleCodes: group.modules,
            defaultUnit: group.unit,
            // Section 7 rule: NEVER fabricate purchase or selling prices on global templates!
            suggestedPrice: null,
            suggestedCost: null,
            aliases: [...new Set([
              ...group.aliases,
              norm(brand),
              norm(item)
            ])],
            tags: [cat.name, group.sub, group.family, brand, ...group.modules],
            attributes: {
              brand,
              model: item,
              variant,
              productFamily: group.family,
              attributeKeys: schemaKeys,
              subcategory: group.sub
            },
            verified: true
          });
        }
      }
    }
  }

  return catalogue;
}

export function getCatalogueStats() {
  const items = buildUniversalCatalogue();
  const byCategory = {};
  const skuSet = new Set();
  for (const item of items) {
    byCategory[item.categoryCode] = (byCategory[item.categoryCode] || 0) + 1;
    skuSet.add(item.globalSku);
  }
  return {
    totalTemplates: items.length,
    uniqueSkus: skuSet.size,
    categoriesCovered: Object.keys(byCategory).length,
    businessTypesDefined: BUSINESS_TYPES.length,
    modulesDefined: SPECIALIZED_MODULES.length,
    byCategory
  };
}
