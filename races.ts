export const races = ["Критериум М", "Критериум Ж", "FGFS", "Трекстенд"];
const prices = { crit: 4000, skills: 3000 };
const group = (i: number) => (i < 2 ? "crit" : "skills");
export const fee = (i: number) => prices[group(i)];
export const total = (ids: number[]) =>
  ids.some((i) => i === 0 || i === 1)
    ? prices.crit
    : ids.length
      ? prices.skills
      : 0;
