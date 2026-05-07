export type Customer = {
  id?: number;
  uuid?: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
};

export type CustomerInput = {
  name: string;
  email?: string;
  phone?: string;
  address?: string;
};
