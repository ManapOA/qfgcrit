export const races = ["Критериум М", "Критериум Ж", "FGFS", "Трекстенд"];
const prices = { crit: 4000, skills: 3000 };
const group = (i: number) => (i < 2 ? "crit" : "skills");
export const fee = (i: number) => prices[group(i)];
export const total = (ids: number[]) =>
  [...new Set(ids.map(group))].reduce((sum, key) => sum + prices[key], 0);
