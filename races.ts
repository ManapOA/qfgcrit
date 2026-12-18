export const races = ["Критериум М", "Критериум Ж", "FGFS", "Трекстенд"];
export const fee = (i: number) => (i < 2 ? 4000 : 3000);
export const total = (ids: number[]) => ids.reduce((sum, i) => sum + fee(i), 0);
