import { useState, useEffect, createContext, useContext } from 'react';
import { useParams } from 'react-router-dom';

interface CartItem {
  id: string;
  name: string;
  price: number;
  quantity: number;
  maxQuantity: number;
  image?: string;
}

interface CartContextType {
  cartItems: CartItem[];
  addToCart: (product: any, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  updatePrices: (prices: Record<string, number>) => void;
  clearCart: () => void;
  getCartItemCount: () => number;
  getCartTotal: () => number;
}

const CartContext = createContext<CartContextType | undefined>(undefined);
const CART_EVENT = 'shop-cart-updated';

// Every shop used to share this one cart. It doesn't say which shop its items
// came from, so it can't be split up.
localStorage.removeItem('shop-cart');

export function useCart() {
  const context = useContext(CartContext);
  // One cart per shop. App.tsx remounts the storefront when the shop changes, so
  // this stays the same for as long as a component is on the page.
  const { domain } = useParams<{ domain: string }>();
  const cartKey = `shop-cart:${domain}`;
  if (!context) {
    // Fallback implementation for when not using CartProvider
    const [cartItems, setCartItems] = useState<CartItem[]>(() => {
      const saved = localStorage.getItem(cartKey);
      return saved ? JSON.parse(saved) : [];
    });

    useEffect(() => {
      const serialized = JSON.stringify(cartItems);
      if (localStorage.getItem(cartKey) !== serialized) {
        localStorage.setItem(cartKey, serialized);
        // Let other components using this hook (e.g. the header cart badge) update
        window.dispatchEvent(new Event(CART_EVENT));
      }
    }, [cartItems, cartKey]);

    // Stay in sync with changes made by other components or browser tabs
    useEffect(() => {
      const sync = () => {
        const saved = localStorage.getItem(cartKey) || '[]';
        setCartItems(prev => (JSON.stringify(prev) === saved ? prev : JSON.parse(saved)));
      };
      window.addEventListener(CART_EVENT, sync);
      window.addEventListener('storage', sync);
      return () => {
        window.removeEventListener(CART_EVENT, sync);
        window.removeEventListener('storage', sync);
      };
    }, [cartKey]);

    const addToCart = (product: any, quantity: number) => {
      setCartItems(prev => {
        const existingItem = prev.find(item => item.id === product.id);
        if (existingItem) {
          const newQuantity = Math.min(existingItem.quantity + quantity, product.maxQuantity || 999);
          return prev.map(item =>
            item.id === product.id
              ? { ...item, quantity: newQuantity }
              : item
          );
        }
        return [...prev, {
          id: product.id,
          name: product.name,
          price: product.price,
          quantity: Math.min(quantity, product.maxQuantity || 999),
          maxQuantity: product.maxQuantity || 999,
          image: product.images?.[0]
        }];
      });
    };

    const removeFromCart = (productId: string) => {
      setCartItems(prev => prev.filter(item => item.id !== productId));
    };

    const updateQuantity = (productId: string, quantity: number) => {
      if (quantity <= 0) {
        removeFromCart(productId);
        return;
      }
      setCartItems(prev =>
        prev.map(item =>
          item.id === productId
            ? { ...item, quantity: Math.min(quantity, item.maxQuantity) }
            : item
        )
      );
    };

    const updatePrices = (prices: Record<string, number>) => {
      setCartItems(prev =>
        prev.map(item => ({ ...item, price: prices[item.id] ?? item.price }))
      );
    };

    const clearCart = () => {
      setCartItems([]);
    };

    const getCartItemCount = () => {
      return cartItems.reduce((total, item) => total + item.quantity, 0);
    };

    const getCartTotal = () => {
      return cartItems.reduce((total, item) => total + (item.price * item.quantity), 0);
    };

    return {
      cartItems,
      addToCart,
      removeFromCart,
      updateQuantity,
      updatePrices,
      clearCart,
      getCartItemCount,
      getCartTotal
    };
  }
  return context;
}