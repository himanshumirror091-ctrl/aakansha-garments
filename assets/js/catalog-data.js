/* ==========================================================================
   AAKANSHA GARMENT'S — Dynamic A-Z Categories, Occasion ("Kab Kaise Chahiye") & Products
   Owner: Abhishek Aakansha | 6261778522 | Main Market, Geedam, Dantewada
   ========================================================================== */

const STORE_CONFIG = {
  name: "Aakansha Garment's",
  nameHi: "न्यू आकांक्षा गारमेंट्स",
  owner: "Abhishek Aakansha",
  phone: "6261778522",
  whatsapp: "916261778522",
  address: "Main Market, Geedam, Dantewada, Chhattisgarh, India",
  adminRoute: "/AakanshaGarmentsCNTRL"
};

const DEFAULT_CATEGORIES = [
  { id: "all", en: "All A–Z Clothes", hi: "सभी A–Z कपड़े" },
  { id: "sarees", en: "Sarees & Bridal", hi: "साड़ी व ब्राइडल" },
  { id: "kurtis", en: "Kurtis & Suits", hi: "कुर्ती व सूट" },
  { id: "mens", en: "Men's Wear", hi: "मेन्स वियर" },
  { id: "kids", en: "Kids & Uniforms", hi: "किड्स व यूनिफॉर्म" },
  { id: "winter", en: "Winter & Hosiery", hi: "विंटर व होज़ियरी" },
  { id: "dupatta", en: "Dupatta & Fabrics", hi: "दुपट्टा व थान कपड़ा" }
];

const DEFAULT_OCCASIONS = [
  { id: "all", en: "Any Occasion (Kab/Kaise)", hi: "सभी अवसर (कब/कैसे चाहिए)" },
  { id: "wedding", en: "Wedding & Bridal", hi: "शादी-ब्याह / ब्राइडल" },
  { id: "festival", en: "Festival & Puja", hi: "त्योहार / पूजा" },
  { id: "daily", en: "Daily / Casual Wear", hi: "रोज़ाना / घर व मार्केट" },
  { id: "office", en: "Office & Formal", hi: "ऑफिस / फॉर्मल" },
  { id: "school", en: "School & Uniform", hi: "स्कूल यूनिफॉर्म" },
  { id: "winter", en: "Winter / Cold", hi: "सर्दियों के लिए" },
  { id: "summer", en: "Summer / Cotton", hi: "गर्मियों / सूती" }
];

const BASE_PRODUCTS = [
  { cat: "sarees", occasion: "wedding", en: "Banarasi Zari Silk Saree", hi: "बनारसी ज़री सिल्क साड़ी", img: "assets/images/saree-showcase.jpg", price: 1450, sizes: "Free Size + Blouse" },
  { cat: "kurtis", occasion: "festival", en: "Teal Embroidered Anarkali Suit", hi: "टील एम्ब्रॉयडर्ड अनारकली सूट", img: "assets/images/teal-anarkali.jpg", price: 1190, sizes: "M, L, XL, XXL" },
  { cat: "kurtis", occasion: "festival", en: "Ivory Organza Dupatta Suit Set", hi: "आइवरी ऑर्गेंजा दुपट्टा सूट सेट", img: "assets/images/white-suit-dupatta.jpg", price: 1299, sizes: "S, M, L, XL" },
  { cat: "kurtis", occasion: "daily", en: "Pearl Designer Cotton Kurti", hi: "पर्ल डिज़ाइनर कॉटन कुर्ती", img: "assets/images/kurti-pack.jpg", price: 549, sizes: "M, L, XL, XXL" },
  { cat: "sarees", occasion: "festival", en: "Festive Bandhani Saree", hi: "फेस्टिव बंधनी साड़ी", img: "assets/images/ethnic-duo.jpg", price: 899, sizes: "5.5m + 0.8m Blouse" },
  { cat: "mens", occasion: "office", en: "Men's Formal & Casual Shirt", hi: "मेन्स फॉर्मल व कैज़ुअल शर्ट", img: "assets/images/shop-shelves.jpg", price: 650, sizes: "38, 40, 42, 44" },
  { cat: "mens", occasion: "daily", en: "Men's Stretch Denim Jeans", hi: "मेन्स स्ट्रेच डेनिम जींस", img: "assets/images/shop-shelves.jpg", price: 950, sizes: "28, 30, 32, 34, 36" },
  { cat: "kids", occasion: "festival", en: "Kids Festive Frock & Ethnic Set", hi: "किड्स फेस्टिव फ्रॉक व एथनिक सेट", img: "assets/images/shop-front.jpg", price: 599, sizes: "2Y – 12Y" },
  { cat: "kids", occasion: "school", en: "School Uniform & Sports Dress", hi: "स्कूल यूनिफॉर्म व स्पोर्ट्स ड्रेस", img: "assets/images/shop-front.jpg", price: 480, sizes: "All School Sizes" },
  { cat: "winter", occasion: "winter", en: "Woollen Sweater & Hoodie", hi: "ऊनी स्वेटर व हुडी", img: "assets/images/shop-shelves.jpg", price: 799, sizes: "S to XXL" },
  { cat: "dupatta", occasion: "summer", en: "Cotton Than Suiting & Fabric", hi: "कॉटन थान सूटिंग व कपड़ा", img: "assets/images/shop-shelves.jpg", price: 320, sizes: "Per Meter / Cut" },
  { cat: "winter", occasion: "daily", en: "Men's & Women's Hosiery", hi: "मेन्स व लेडीज़ होज़ियरी", img: "assets/images/shop-shelves.jpg", price: 199, sizes: "S, M, L, XL" }
];

// 10 clean sample products — Admin can add unlimited more products from /AakanshaGarmentsCNTRL
const GENERATED_CATALOG = BASE_PRODUCTS.slice(0, 10).map((base, i) => ({
  id: `AG-${1001 + i}`,
  cat: base.cat,
  occasion: base.occasion,
  nameEn: base.en,
  nameHi: base.hi,
  img: base.img,
  price: base.price,
  sizes: base.sizes,
  stock: 10 + (i * 3),
  badge: i < 3 ? "NEW ARRIVAL" : "SAMPLE ITEM"
}));

window.AGStoreData = {
  getCategories() {
    try {
      const custom = JSON.parse(localStorage.getItem("ag_custom_categories") || "[]");
      return [...DEFAULT_CATEGORIES, ...custom];
    } catch {
      return DEFAULT_CATEGORIES;
    }
  },
  addCategory(en, hi) {
    const id = en.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || ("cat-" + Date.now());
    const custom = JSON.parse(localStorage.getItem("ag_custom_categories") || "[]");
    custom.push({ id, en, hi: hi || en });
    localStorage.setItem("ag_custom_categories", JSON.stringify(custom));
    return id;
  },
  getOccasions() {
    try {
      const custom = JSON.parse(localStorage.getItem("ag_custom_occasions") || "[]");
      return [...DEFAULT_OCCASIONS, ...custom];
    } catch {
      return DEFAULT_OCCASIONS;
    }
  },
  addOccasion(en, hi) {
    const id = en.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || ("occ-" + Date.now());
    const custom = JSON.parse(localStorage.getItem("ag_custom_occasions") || "[]");
    custom.push({ id, en, hi: hi || en });
    localStorage.setItem("ag_custom_occasions", JSON.stringify(custom));
    return id;
  },
  getCatalog() {
    try {
      const customProducts = JSON.parse(localStorage.getItem("ag_custom_products") || "[]");
      return [...customProducts, ...GENERATED_CATALOG];
    } catch {
      return GENERATED_CATALOG;
    }
  },
  getOrders() {
    try {
      return JSON.parse(localStorage.getItem("ag_orders_list") || "[]");
    } catch {
      return [];
    }
  },
  addOrderBill({ customer, area, item, category, qty, amount, payment }) {
    const orders = this.getOrders();
    const nextNo = 26001 + orders.length;
    const bill = {
      rowNo: orders.length + 1,
      billNo: `BILL-${nextNo}`,
      customer: customer || "Walk-in / Admin Stock",
      area: area || "Geedam",
      item,
      category: (category || "GARMENT").toUpperCase(),
      qty: Number(qty) || 1,
      amount: Number(amount) || 0,
      payment: payment || "Pending Payment",
      status: "Pending",
      date: new Date().toLocaleDateString("en-IN")
    };
    orders.unshift(bill);
    localStorage.setItem("ag_orders_list", JSON.stringify(orders));
    return bill;
  },
  markDelivered(billNo) {
    const orders = this.getOrders();
    const target = orders.find((o) => o.billNo === billNo);
    if (target) {
      target.status = "Completed";
      target.deliveredAt = new Date().toLocaleString("en-IN");
      localStorage.setItem("ag_orders_list", JSON.stringify(orders));
    }
    return target;
  },
  addProduct(prod) {
    const customProducts = JSON.parse(localStorage.getItem("ag_custom_products") || "[]");
    const newItem = {
      id: `AG-NEW-${Math.floor(100 + Math.random() * 900)}`,
      cat: prod.cat,
      occasion: prod.occasion,
      nameEn: prod.nameEn,
      nameHi: prod.nameHi || prod.nameEn,
      img: prod.img || "assets/images/shop-shelves.jpg",
      price: Number(prod.price) || 499,
      sizes: prod.sizes || "Free Size",
      stock: Number(prod.stock) || 10,
      badge: "ADMIN ADDED"
    };
    customProducts.unshift(newItem);
    localStorage.setItem("ag_custom_products", JSON.stringify(customProducts));
    // Auto-create Pending Bill when Admin adds a product
    this.addOrderBill({
      customer: "Admin Added Stock",
      area: "Main Market, Geedam",
      item: newItem.nameEn,
      category: newItem.cat,
      qty: newItem.stock,
      amount: newItem.price * newItem.stock,
      payment: "Stock Entry"
    });
    return newItem;
  }
};
