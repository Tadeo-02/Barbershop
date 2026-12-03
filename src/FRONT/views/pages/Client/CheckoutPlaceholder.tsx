// GUI2.2.x placeholder - checkout se implementa en próximo prompt
import { useParams } from "react-router-dom";

const CheckoutPlaceholder = () => {
  const { nroOrden } = useParams<{ nroOrden: string }>();
  return (
    <div style={{ padding: 20 }}>
      <h2>Checkout</h2>
      <p>Pedido creado. nroOrden: {nroOrden}</p>
      <p>Esta pantalla se implementa en el próximo prompt (CUU2.2).</p>
    </div>
  );
};

export default CheckoutPlaceholder;
