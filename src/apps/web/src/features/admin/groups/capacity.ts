export const CAPACITY_MIN = 3;
export const CAPACITY_MAX = 12;

export const capacityValid = (value: string) => {
  const n = Number(value);
  return value.trim() !== '' && Number.isInteger(n) && n >= CAPACITY_MIN && n <= CAPACITY_MAX;
};
