import type { Customer } from "@/types/customer";
import type { Product } from "@/types/product";

export type SaleStatus = "UNPAID" | "PARTIAL" | "PAID";
export type PaymentMethod = "CASH" | "CARD" | "ABA" | "ACLEDA" | "WING";

export type Sale = {
  id?: number;
  uuid?: string;
  customer?: Customer | number;
  customerId?: number | string;
  product?: Product | number;
  productId?: number | string;
  qty: number;
  price: number;
  totalAmount: number;
  orderDate: string;
  status: SaleStatus;
  paymentMethod?: PaymentMethod;
};

export type SaleInput = {
  customerId: number | string;
  productId: number | string;
  qty: number;
  price: number;
  totalAmount: number;
  orderDate: string;
  status: SaleStatus;
  paymentMethod?: PaymentMethod;
};