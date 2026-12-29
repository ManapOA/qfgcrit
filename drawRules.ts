// The currently published round is exclusively for the women's race.
export const category = "Женская категория";
export const joinLabel = "Участвовать · " + category;
export const freeSlots = 3;
export const discountSlots = 3;
export const prizeSlots = freeSlots + discountSlots;
export const prizeSummary = `Первые ${freeSlots} участницы получают бесплатный лот, следующие ${discountSlots} — лот со скидкой 50%. С ${prizeSlots + 1}-го места — резерв.`;

export const startNotice =
  "Как только откроется приём заявок, бот отправит анонс всем, кто нажал «Запустить» (/start) и не отключил уведомления.";
