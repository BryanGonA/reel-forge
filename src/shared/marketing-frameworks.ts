import type { BrandProfile, MarketingAngle } from "./types.ts";

export interface MarketingFrameworkMeta {
  id: MarketingAngle;
  label: string;
  shortDesc: string;
  psychologyPrinciple: string;
  hookTemplates: string[];
  storyArcFormula: string;
  ctaTrigger: string;
}

export const MARKETING_FRAMEWORKS: Record<MarketingAngle, MarketingFrameworkMeta> = {
  "loss-aversion": {
    id: "loss-aversion",
    label: "Aversión a la pérdida",
    shortDesc: "Expone lo que el cliente pierde hoy al no actuar (2× más potente que prometer ganancias).",
    psychologyPrinciple:
      "Loss Aversion + Inversion (Marketing Psychology): las personas actúan el doble de rápido para evitar perder margen, clientes o tiempo que para obtener una ganancia abstracta.",
    hookTemplates: [
      "El error silencioso que te está costando clientes cada semana",
      "Por qué tu competencia vende lo mismo más caro que tú",
      "Deja de regalar margen por este único detalle",
    ],
    storyArcFormula:
      "Frame 1: Encuesta que expone el costo oculto → Frame 2: Evidencia del problema → Frame 3: Solución tangible → Frame 4: CTA directo por DM.",
    ctaTrigger: "Guárdalo y envíaselo a alguien que todavía comete este error.",
  },
  "contrast-effect": {
    id: "contrast-effect",
    label: "Efecto Contraste",
    shortDesc: "Antes vs. Después visual que cambia el precio percibido en 2 segundos.",
    psychologyPrinciple:
      "Contrast Effect + Anchoring: el cerebro evalúa valor por comparación inmediata; mostrar lo genérico junto a tu propuesta eleva el valor percibido al instante.",
    hookTemplates: [
      "Mismo producto, doble valor percibido en 3 segundos",
      "Mira la diferencia entre vender barato y construir marca",
      "Antes vs. Después: por qué este detalle cambia el precio",
    ],
    storyArcFormula:
      "Frame 1: Comparativa rápida con votación → Frame 2: Qué cambia en la mente del comprador → Frame 3: Producto estrella en contexto → Frame 4: Link / DM.",
    ctaTrigger: "Vota cuál elegirías y escríbenos para personalizar el tuyo.",
  },
  "jobs-to-be-done": {
    id: "jobs-to-be-done",
    label: "Resultado real (JTBD)",
    shortDesc: "Vende el resultado y estatus que busca tu cliente, nunca características técnicas.",
    psychologyPrinciple:
      "Jobs to Be Done + Present Bias: nadie compra un producto por su ficha técnica; lo «contrata» para lograr un resultado rápido y visible hoy.",
    hookTemplates: [
      "Cómo lograr que tus clientes presuman tu pedido en historias",
      "El atajo más simple para verte como una marca premium hoy",
      "No vendas un producto más: entrega una experiencia memorable",
    ],
    storyArcFormula:
      "Frame 1: Deseo inmediato del cliente → Frame 2: El obstáculo común → Frame 3: Cómo tu producto resuelve ese trabajo hoy → Frame 4: CTA claro.",
    ctaTrigger: "Escríbenos «QUIERO» por DM y te ayudamos a armar el tuyo.",
  },
  "social-proof": {
    id: "social-proof",
    label: "Prueba Social & Deseo",
    shortDesc: "Activa el deseo mimético mostrando por qué otros eligen y recomiendan tu marca.",
    psychologyPrinciple:
      "Mimetic Desire + Availability Heuristic: deseamos lo que vemos que otros valoran y presumen; hacer tangible el resultado en clientes reales reduce la fricción de compra.",
    hookTemplates: [
      "Por qué tantos emprendedores están cambiando a esto",
      "El pedido que más nos repiten esta semana (y por qué)",
      "Así se ve cuando tus clientes te recomiendan sin pedirlo",
    ],
    storyArcFormula:
      "Frame 1: Pregunta abierta / dato de tendencia → Frame 2: Detrás de cámaras real → Frame 3: Favorito más pedido → Frame 4: Caja de respuesta / DM.",
    ctaTrigger: "Responde esta historia con tu idea y te mostramos opciones.",
  },
  "curiosity-gap": {
    id: "curiosity-gap",
    label: "Brecha de Curiosidad",
    shortDesc: "Abre un loop mental en el segundo 0 para disparar retención hasta el final.",
    psychologyPrinciple:
      "Zeigarnik Effect + Curiosity Gap: el cerebro odia los bucles abiertos y sostiene la atención hasta cerrar la respuesta, multiplicando el tiempo de retención.",
    hookTemplates: [
      "El 90% ignora este detalle (y ahí está la diferencia)",
      "Casi nadie nota esto hasta que ve el resultado final",
      "La verdadera razón por la que unos venden sin bajar precios",
    ],
    storyArcFormula:
      "Frame 1: Afirmación contraintuitiva → Frame 2: Giro inesperado → Frame 3: Demostración visual → Frame 4: CTA + loop de respuesta.",
    ctaTrigger: "Guarda esto para aplicarlo en tu próximo lanzamiento.",
  },
  "ikea-endowment": {
    id: "ikea-endowment",
    label: "Personalización (IKEA)",
    shortDesc: "Hace que el cliente imagine SU propia marca/nombre y sienta el producto suyo.",
    psychologyPrinciple:
      "IKEA Effect + Endowment Effect: valoramos mucho más aquello que co-creamos o personalizamos; invitar al cliente a imaginar su versión acelera la decisión.",
    hookTemplates: [
      "Imagina tu logo brillando así en cada entrega",
      "3 formas de personalizar tu marca sin invertir una fortuna",
      "Haz que cada cliente reconozca tu pedido antes de abrirlo",
    ],
    storyArcFormula:
      "Frame 1: Invitación visual a elegir estilo (A vs B) → Frame 2: Proceso de personalización → Frame 3: Resultado terminado → Frame 4: Cotiza el tuyo por DM.",
    ctaTrigger: "Cuéntanos cómo imaginas el tuyo y te asesoramos hoy.",
  },
};

export const MARKETING_ANGLE_LIST: MarketingFrameworkMeta[] = Object.values(MARKETING_FRAMEWORKS);

export function buildMarketingPromptBlock(angle: MarketingAngle): string {
  const fw = MARKETING_FRAMEWORKS[angle];
  return [
    `MARKETING PSYCHOLOGY FRAMEWORK (${fw.label}):`,
    `- Core Principle: ${fw.psychologyPrinciple}`,
    `- Hook Inspiration: ${fw.hookTemplates.join(" | ")}`,
    `- Narrative Structure: ${fw.storyArcFormula}`,
    `- Ethical Persuasion Rule: Never invent fake scarcity, fake discounts, or unverified claims. Ground persuasion in genuine customer outcomes and brand guardrails.`,
    `- Recommended CTA Trigger: ${fw.ctaTrigger}`,
  ].join("\n");
}

export function buildFallbackMarketingAdvice(
  brand: Pick<BrandProfile, "name" | "audience" | "freeShippingNote">,
  angle: MarketingAngle,
): {
  angleLabel: string;
  whyItWorks: string;
  recommendedHook: string;
  storyTip: string;
  avoidMistake: string;
} {
  const fw = MARKETING_FRAMEWORKS[angle];
  return {
    angleLabel: fw.label,
    whyItWorks: fw.psychologyPrinciple,
    recommendedHook: fw.hookTemplates[0]!,
    storyTip: `${fw.storyArcFormula} Incluye el CTA hacia ${brand.name}${brand.freeShippingNote ? ` (${brand.freeShippingNote})` : ""}.`,
    avoidMistake:
      "Evita empezar con saludos genéricos («Hola chicos») o listar 5 productos sin un solo foco narrativo; cada pieza debe resolver una sola objeción.",
  };
}
