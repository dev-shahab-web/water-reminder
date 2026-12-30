import { addLocalDays } from '../../utils/date';

/** The seven local days, Monday first, of the week containing the date. */
export const getWeekDays = (date: Date): Date[] => {
  const monday = addLocalDays(date, -((date.getDay() + 6) % 7));

  return Array.from({ length: 7 }, (_, index) => addLocalDays(monday, index));
};
