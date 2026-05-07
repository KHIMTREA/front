import type { Product } from "@/types/product";

export type MovementType = "IN" | "OUT" | "ADJUSTMENT";

export type Stock = {
  id?: number;
  uuid?: string;
  /** Some backends use `uid` for UUID */
  uid?: string;
  product?: Product | number;
  productId?: number | string;
  product_id?: number | string;
  movementType: MovementType;
  movement_type?: MovementType;
  qty: number;
  createdAt?: string | number | number[] | null;
  created_at?: string | number | number[] | null;
};

export type StockInput = {
  productId: number | string;
  movementType: MovementType;
  qty: number;
};
