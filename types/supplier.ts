export type Supplier = {
  id?: number;
  uuid?: string;
  name: string;
  phone?: string;
  email?: string;
  password?: string;
  address?: string;
  status: boolean;
  createdAt?: string;
};

export type SupplierInput = {
  name: string;
  phone?: string;
  email?: string;
  password?: string;
  address?: string;
  status: boolean;
};
