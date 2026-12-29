export const navLinks = [
  { href: "/#top", label: "Home" },
  { href: "/#about", label: "About Us" },
  { href: "/#services", label: "What We Do" },
  { href: "/#impact", label: "Our Impact" },
  { href: "/#contact", label: "Contact" },
];

/** One rice field through the year, told as the visitor scrolls the 3D scene. */
export const season = [
  { tag: "PLANTING", title: "It starts in shallow water", text: "Young rice stands in rows, with water between them. The water keeps the roots fed and holds back weeds while the plants are small." },
  { tag: "GROWING", title: "Then the rows close over", text: "Each seedling sends up new shoots until the leaves meet and shade the ground. This is when the field needs the closest watching." },
  { tag: "HARVEST", title: "Gold means it is ready", text: "The grain fills, the heads bend and the water is drained away. Then the rice is cut, threshed, dried and bagged." },
];

export const pillars = [
  { icon: "⌁", title: "Agricultural production", text: "Building productive farming operations rooted in practical knowledge and responsible resource use." },
  { icon: "⌘", title: "Technology-enabled operations", text: "Applying useful technology and coordinated systems to make agricultural activity more efficient." },
  { icon: "✳", title: "Sustainable value creation", text: "Connecting production, processing, and markets to create enduring value across the chain." },
];

/** `inquiry` is the inquiry type chosen in the contact form when the card is clicked. */
export const services = [
  { icon: "↟", tag: "PRODUCTION", title: "Agricultural Production", text: "Crop cultivation, livestock, poultry, and aquaculture operations.", label: "agricultural production", inquiry: "general" },
  { icon: "◈", tag: "VALUE ADDITION", title: "Agro-Processing", text: "Processing agricultural produce into higher-value products.", label: "agro-processing", inquiry: "agro_processing" },
  { icon: "⇄", tag: "TRADE", title: "Commodity Trading & Logistics", text: "Commodity sourcing, aggregation, distribution, and market access.", label: "commodity trading and logistics", inquiry: "commodity" },
  { icon: "⌖", tag: "EXPERTISE", title: "Farm Management & Advisory", text: "Farm operations support, agronomic advisory, and capacity building.", label: "farm management and advisory", inquiry: "farming_services" },
  { icon: "₦", tag: "SUPPORT", title: "Agribusiness Finance & Farmer Support", text: "Supporting agricultural stakeholders through structured agribusiness support models.", label: "agribusiness finance and farmer support", inquiry: "farmer_support" },
  { icon: "⌬", tag: "INNOVATION", title: "Research & Development", text: "Innovation, agricultural research, and development of improved farming systems.", label: "research and development", inquiry: "general" },
];

export const process = [
  { icon: "✳", title: "Production", text: "Grow with purpose." },
  { icon: "▤", title: "Aggregation", text: "Bring supply together." },
  { icon: "◈", title: "Processing", text: "Add value at source." },
  { icon: "⇢", title: "Logistics", text: "Move with efficiency." },
  { icon: "◎", title: "Market access", text: "Connect to opportunity." },
];

export const whyList = [
  "Technology-enabled agricultural coordination",
  "Sustainable farming practices",
  "Improved market access and value addition",
  "Strategic partnerships and collaboration",
  "Food security and rural economic development",
];

export const impact = [
  { icon: "✳", title: "Food security", text: "Contributing to stronger, more resilient food systems." },
  { icon: "♧", title: "Rural job creation", text: "Supporting livelihoods and opportunity across rural communities." },
  { icon: "↗", title: "Reduced post-harvest losses", text: "Improving coordination, handling, and routes to market." },
  { icon: "♻", title: "Sustainable practices", text: "Encouraging responsible production and resource stewardship." },
];

/**
 * Inquiry options. `value` is what the Rust API stores; `label` is what the
 * visitor sees. Every value must also be in INQUIRY_TYPES in
 * backend/src/inquiry.rs, or the API rejects it.
 */
export const inquiryOptions = [
  { value: "general", label: "General Inquiry" },
  { value: "commodity", label: "Commodity Supply" },
  { value: "strategic_partnership", label: "Agricultural Partnership" },
  { value: "investment", label: "Investment Inquiry" },
  { value: "farming_services", label: "Farm Management Services" },
  { value: "agro_processing", label: "Agro-Processing" },
  { value: "farmer_support", label: "Farmer Support" },
  { value: "other", label: "Other" },
];

export const footerExplore = [
  { href: "/#about", label: "About us" },
  { href: "/#services", label: "What we do" },
  { href: "/#approach", label: "Our approach" },
  { href: "/#impact", label: "Our impact" },
];
export const footerServices = [
  { href: "/#services", label: "Agricultural production" },
  { href: "/#services", label: "Agro-processing" },
  { href: "/#services", label: "Commodity trading" },
  { href: "/#services", label: "Farm advisory" },
];
