export type Day = {
  date: string; // YYYY-MM-DD
  salary: number;
  tips: number;
  cash: number;
  debt: number;
  expenses: number;
  note: string;
};

export type Report = {
  id: number;
  createdAt: string; // ISO
  text: string;
  screen: string;
  device: string;
  image: string; // data URL або порожньо
  done: boolean;
};
