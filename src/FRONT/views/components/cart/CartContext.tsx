// CUU2.1 - CartContext con persistencia por codUsuario
import React, { createContext, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "../user/AuthContext";
import type { CartItem } from "../../../types/order";

interface CartContextValue {
  items: CartItem[];
  addItem: (item: Omit<CartItem, "cantidad">, cantidad: number) => void;
  setQuantity: (codProducto: string, cantidad: number) => void;
  removeItem: (codProducto: string) => void;
  clear: () => void;
  totalItems: number;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

const storageKey = (codUsuario?: string) => `cart:${codUsuario || "anon"}`;

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const key = storageKey(user?.codUsuario);
  const [items, setItems] = useState<CartItem[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      setItems(raw ? (JSON.parse(raw) as CartItem[]) : []);
    } catch {
      setItems([]);
    }
  }, [key]);

  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(items));
    } catch {
      // ignore storage errors
    }
  }, [items, key]);

  // CUU2.1 paso 2 - agregar producto y cantidad
  const addItem: CartContextValue["addItem"] = (item, cantidad) => {
    setItems((prev) => {
      const idx = prev.findIndex((p) => p.codProducto === item.codProducto);
      const max = item.stockProducto;
      if (idx >= 0) {
        const next = [...prev];
        const newQty = Math.min(next[idx].cantidad + cantidad, max);
        next[idx] = { ...next[idx], ...item, cantidad: Math.max(1, newQty) };
        return next;
      }
      return [...prev, { ...item, cantidad: Math.max(1, Math.min(cantidad, max)) }];
    });
  };

  // CUU2.1 CA - modificar cantidad
  const setQuantity: CartContextValue["setQuantity"] = (codProducto, cantidad) => {
    setItems((prev) =>
      prev
        .map((p) =>
          p.codProducto === codProducto
            ? { ...p, cantidad: Math.max(1, Math.min(cantidad, p.stockProducto)) }
            : p,
        )
        .filter((p) => p.cantidad > 0),
    );
  };

  const removeItem: CartContextValue["removeItem"] = (codProducto) => {
    setItems((prev) => prev.filter((p) => p.codProducto !== codProducto));
  };

  const clear = () => setItems([]);

  const totalItems = useMemo(() => items.reduce((acc, i) => acc + i.cantidad, 0), [items]);

  const value = useMemo(
    () => ({ items, addItem, setQuantity, removeItem, clear, totalItems }),
    [items, totalItems],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
};

// eslint-disable-next-line react-refresh/only-export-components
export const useCart = (): CartContextValue => {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
};
