import { useApp } from '../context/AppContext';
// Opens the UPI payment window. Amounts always come from the server.
export function useCheckout() {
  const { setPaying } = useApp();
  return { start(registrationId, couponCode, onDone) { setPaying({ registrationId, couponCode, onDone }); } };
}
