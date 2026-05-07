import type { Sale } from "@/types/sale";

export type PaymentMethod = "CASH" | "CARD" | "TRANSFER" | "OTHER";

export type Payment = {
  id?: number;
  sale?: Sale | number;
  saleId?: number | string;
  paymentMethod: PaymentMethod;
  amount: number;
  paymentDate: string;
};

export type PaymentInput = {
  saleId: number | string;
  paymentMethod: PaymentMethod;
  amount: number;
  paymentDate: string;
};
