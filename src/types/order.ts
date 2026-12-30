export const ORDER_STATUSES = ["pending", "processing", "shipped", "delivered", "cancelled"] as const

export type OrderStatus = (typeof ORDER_STATUSES)[number]

export interface OrderItem {
  product: string
  name: string
  price: number
  quantity: number
  image?: string
  // Missing on older orders
  colorName?: string
  sizeLabel?: string
}

export interface Order {
  _id: string
  items?: OrderItem[]
  totalPrice: number
  orderStatus: OrderStatus
  trackingNumber?: string
  createdAt?: string
}
