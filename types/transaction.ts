import type { Customer } from "@/types/customer";
import type { Supplier } from "@/types/supplier";

export type Transaction = {
  id?: number;
  uuid?: string;
  transactionCode: string;
  customer?: Customer | number | string | null;
  customerId?: number | string | null;
  supplier?: Supplier | number | string | null;
  supplierId?: number | string | null;
  type: string;
  date: string;
  discountAmount?: number | null;
  tax?: number | null;
  status?: boolean | null;
  totalAmount?: number | null;
  createdAt?: string;
  updatedAt?: string;
};

export type TransactionInput = {
  transactionCode: string;
  customerId?: number | string | null;
  supplierId?: number | string | null;
  type: string;
  date: string;
  discountAmount?: number | null;
  tax?: number | null;
  status: boolean;
  totalAmount: number;
};
