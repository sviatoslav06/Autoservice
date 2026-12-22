/** Реквізити для друкованих документів. Задаються у frontend/.env для кожного СТО. */
export const SHOP = {
  name: import.meta.env.VITE_SHOP_NAME || 'Автосервіс',
  address: import.meta.env.VITE_SHOP_ADDRESS || '',
  phone: import.meta.env.VITE_SHOP_PHONE || '',
  taxId: import.meta.env.VITE_SHOP_TAX_ID || ''
};
