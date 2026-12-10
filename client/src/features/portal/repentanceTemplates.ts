export const repentanceCardTemplates = [
  {
    id: "repentance",
    title: "懺悔",
    url: "/foqicard/cards/repentance-2026_ee414a57.webp",
    fallbackUrl: "/foqicard/cards/repentance-templates/repentance-2026.webp",
    width: 3508,
    height: 2480,
    nameColor: "#595959",
    nameField: { x: 812, y: 1230, width: 132, height: 620, orientation: "vertical" as const },
  },
  {
    id: "gratitude",
    title: "感恩",
    url: "/foqicard/cards/gratitude-2026_ca07202f.webp",
    fallbackUrl: "/foqicard/cards/repentance-templates/gratitude-2026.webp",
    width: 3508,
    height: 2480,
    nameColor: "#34533e",
    nameField: { x: 1016, y: 1090, width: 120, height: 590, orientation: "vertical" as const },
  },
  {
    id: "vow",
    title: "發願",
    url: "/foqicard/cards/vow-2026_c98bc56f.webp",
    fallbackUrl: "/foqicard/cards/repentance-templates/vow-2026.webp",
    width: 3508,
    height: 2480,
    nameColor: "#44136b",
    nameField: { x: 1016, y: 1090, width: 120, height: 590, orientation: "vertical" as const },
  },
] as const;

export type RepentanceTemplateId = (typeof repentanceCardTemplates)[number]["id"];

export function isRepentanceTemplateId(value: unknown): value is RepentanceTemplateId {
  return repentanceCardTemplates.some((template) => template.id === value);
}

export function getRepentanceTemplateAsset(templateId?: RepentanceTemplateId) {
  return repentanceCardTemplates.find((template) => template.id === templateId) ?? repentanceCardTemplates[0];
}

export function selectRandomRepentanceTemplateId(random: () => number = Math.random): RepentanceTemplateId {
  const sample = random();
  const bounded = Number.isFinite(sample) ? Math.max(0, Math.min(sample, 1 - Number.EPSILON)) : 0;
  return repentanceCardTemplates[Math.floor(bounded * repentanceCardTemplates.length)].id;
}
