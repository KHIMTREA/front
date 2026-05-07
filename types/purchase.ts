export type Purchase = {
  id?: number;
  uuid?: string;
  supplier?: {
    id: number;
    name: string;
  } | number;
  supplierId?: number;
  product?: {
    id: number;
    name: string;
  } | number;
  productId?: number;
  qty: number;
  price: number;
  totalAmount: number;
  orderDate: string;
  status?: boolean;
  createdAt?: string;
};

export type PurchaseInput = {
  supplierId: number;
  productId: number;
  qty: number;
  price: number;
  totalAmount: number;
  orderDate: string;
  status?: boolean;
};