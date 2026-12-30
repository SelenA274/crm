"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { isAxiosError } from "axios"
import { useAppSelector } from "@/store/hooks"
import api from "@/lib/axios"
import { toast } from "react-toastify"
import { ORDER_STATUSES, type Order, type OrderStatus } from "@/types/order"

const statusColors: Record<string, string> = {
  pending:    "bg-yellow-50 text-yellow-600",
  processing: "bg-blue-50 text-blue-600",
  shipped:    "bg-purple-50 text-purple-600",
  delivered:  "bg-green-50 text-green-600",
  cancelled:  "bg-red-50 text-red-400",
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (!isAxiosError(error)) return fallback
  const data = error.response?.data as
    | { message?: string; errors?: { message?: string }[] }
    | undefined
  // Validation failures put the useful text in `errors`; `message` is only "Validation error".
  const details = data?.errors?.map((e) => e.message).filter(Boolean).join(", ")
  return details || data?.message || fallback
}

export default function OrdersPage() {
  const { isAuthenticated } = useAppSelector((state) => state.auth)
  const router = useRouter()
  const [orders, setOrders] = useState<Order[]>([])
  const [loading, setLoading] = useState(true)
  const [trackingDrafts, setTrackingDrafts] = useState<Record<string, string>>({})
  const [updating, setUpdating] = useState(false)
  const [orderToCancel, setOrderToCancel] = useState<Order | null>(null)

  useEffect(() => {
    if (!isAuthenticated) { router.push("/login"); return }
    api.get("/order")
      .then((res) => setOrders(res.data.data || []))
      .catch((error) => toast.error(getErrorMessage(error, "Failed to load orders")))
      .finally(() => setLoading(false))
  }, [isAuthenticated, router])

  const updateOrder = async (
    order: Order,
    orderStatus: OrderStatus,
    trackingNumber: string | undefined,
    successMessage: string
  ) => {
    setUpdating(true)
    try {
      // The backend rejects an empty trackingNumber, so leave it out when there is none.
      await api.put(`/order/${order._id}/status`, {
        orderStatus,
        ...(trackingNumber ? { trackingNumber } : {}),
      })
      setOrders((prev) => prev.map((o) => o._id === order._id ? { ...o, orderStatus, trackingNumber } : o))
      setTrackingDrafts((prev) => {
        const next = { ...prev }
        delete next[order._id]
        return next
      })
      toast.success(successMessage)
      return true
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to update order"))
      return false
    } finally {
      setUpdating(false)
    }
  }

  const getTracking = (order: Order) =>
    trackingDrafts[order._id]?.trim() || order.trackingNumber

  const handleStatusChange = (order: Order, orderStatus: OrderStatus) => {
    if (orderStatus === "cancelled") { setOrderToCancel(order); return }
    updateOrder(order, orderStatus, getTracking(order), "Status updated")
  }

  const handleConfirmCancel = async () => {
    if (!orderToCancel) return
    const cancelled = await updateOrder(orderToCancel, "cancelled", orderToCancel.trackingNumber, "Order cancelled")
    if (cancelled) setOrderToCancel(null)
  }

  const closeCancelDialog = () => { if (!updating) setOrderToCancel(null) }

  if (loading) return <main className="px-8 py-10"><p className="text-gray-400">Loading...</p></main>

  return (
    <>
      <main className="px-8 py-10">
        <div className="mb-10">
          <p className="text-[#c9a96e] text-xs tracking-[0.3em] uppercase mb-2">Manage</p>
          <h1 className="font-serif text-4xl text-gray-900">Orders</h1>
        </div>
        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden overflow-x-auto">
          <table className="w-full min-w-[1000px]">
            <thead>
              <tr className="border-b border-gray-100">
                <th className="text-left px-6 py-4 text-xs text-gray-400 uppercase tracking-wider font-medium">Order ID</th>
                <th className="text-left px-6 py-4 text-xs text-gray-400 uppercase tracking-wider font-medium">Items</th>
                <th className="text-left px-6 py-4 text-xs text-gray-400 uppercase tracking-wider font-medium">Total</th>
                <th className="text-left px-6 py-4 text-xs text-gray-400 uppercase tracking-wider font-medium">Status</th>
                <th className="text-left px-6 py-4 text-xs text-gray-400 uppercase tracking-wider font-medium">Tracking</th>
                <th className="text-left px-6 py-4 text-xs text-gray-400 uppercase tracking-wider font-medium">Update</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order, i) => {
                const isCancelled = order.orderStatus === "cancelled"
                const draft = trackingDrafts[order._id]
                const canSaveTracking = !!draft?.trim() && draft.trim() !== order.trackingNumber

                return (
                  <tr key={order._id} className={`border-b border-gray-50 hover:bg-[#faf7f4] transition ${i === orders.length - 1 ? "border-0" : ""}`}>
                    <td className="px-6 py-4 text-sm font-mono text-gray-500">#{order._id.slice(-8)}</td>
                    <td className="px-6 py-4">
                      {order.items?.length ? (
                        <ul className="space-y-2">
                          {order.items.map((item, index) => {
                            const variant = item.colorName || item.sizeLabel
                            return (
                              <li key={index}>
                                <p className="text-sm text-gray-900">{item.name}</p>
                                <p className="text-xs text-gray-400">
                                  {item.quantity} × ${item.price.toFixed(2)}{variant && ` · ${variant}`}
                                </p>
                              </li>
                            )
                          })}
                        </ul>
                      ) : (
                        <span className="text-sm text-gray-400">—</span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-sm font-medium text-gray-900">${order.totalPrice}</td>
                    <td className="px-6 py-4">
                      <span className={`text-xs px-3 py-1 rounded-full font-medium capitalize ${statusColors[order.orderStatus] || "bg-gray-100 text-gray-600"}`}>
                        {order.orderStatus}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <form
                        className="flex items-center gap-2"
                        onSubmit={(e) => {
                          e.preventDefault()
                          if (canSaveTracking) updateOrder(order, order.orderStatus, draft.trim(), "Tracking number saved")
                        }}
                      >
                        <input
                          aria-label={`Tracking number for order ${order._id.slice(-8)}`}
                          placeholder={isCancelled ? "—" : "Tracking number"}
                          value={draft ?? order.trackingNumber ?? ""}
                          onChange={(e) => setTrackingDrafts((prev) => ({ ...prev, [order._id]: e.target.value }))}
                          disabled={isCancelled || updating}
                          className="w-40 text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white focus:outline-none focus:border-[#c9a96e] transition disabled:opacity-50 disabled:cursor-not-allowed"
                        />
                        {!isCancelled && (
                          <button
                            type="submit"
                            disabled={!canSaveTracking || updating}
                            className="bg-[#1a1a1a] text-white px-4 py-1.5 rounded-full hover:bg-[#c9a96e] transition text-xs font-medium disabled:opacity-40 disabled:pointer-events-none"
                          >
                            Save
                          </button>
                        )}
                      </form>
                    </td>
                    <td className="px-6 py-4">
                      <select
                        aria-label={`Status for order ${order._id.slice(-8)}`}
                        value={order.orderStatus}
                        onChange={(e) => handleStatusChange(order, e.target.value as OrderStatus)}
                        disabled={isCancelled || updating}
                        title={isCancelled ? "Cancelled orders cannot be changed" : undefined}
                        className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 bg-white focus:outline-none focus:border-[#c9a96e] transition disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {ORDER_STATUSES.map((s) => (
                          <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
                        ))}
                      </select>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </main>

      {orderToCancel && (
        <div
          className="fixed inset-0 bg-black/40 backdrop-blur-sm flex items-center justify-center z-50 p-4"
          onClick={closeCancelDialog}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cancel-order-title"
            className="bg-white rounded-2xl shadow-xl w-full max-w-md p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-[#c9a96e] text-xs tracking-[0.3em] uppercase mb-1">Orders</p>
            <h2 id="cancel-order-title" className="font-serif text-2xl text-gray-900 mb-3">Cancel this order?</h2>
            <p className="text-sm text-gray-500 leading-relaxed">
              Order <span className="font-mono">#{orderToCancel._id.slice(-8)}</span> (${orderToCancel.totalPrice}) will
              be cancelled and its items returned to stock. This cannot be undone.
            </p>
            <div className="flex gap-3 mt-6">
              <button
                autoFocus
                onClick={closeCancelDialog}
                disabled={updating}
                className="flex-1 border border-gray-200 text-gray-500 py-3 rounded-full hover:bg-gray-50 transition text-sm font-medium disabled:opacity-50"
              >
                Keep Order
              </button>
              <button
                onClick={handleConfirmCancel}
                disabled={updating}
                className="flex-1 bg-[#1a1a1a] text-white py-3 rounded-full hover:bg-[#c9a96e] transition text-sm font-medium disabled:opacity-50"
              >
                {updating ? "Cancelling..." : "Cancel Order"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
