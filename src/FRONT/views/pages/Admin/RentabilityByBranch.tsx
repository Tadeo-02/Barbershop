import { useEffect, useState } from "react";
import styles from "./HomePageAdmin.module.css";
import localStyles from "./RentabilityByBranch.module.css";
import toast from "react-hot-toast";
import { apiFetch } from "../../lib/apiFetch";
import { formatMoney } from "../../utils/moneyUtils";
import logger from "../../lib/logger";

interface RevenueEntry {
  codSucursal: string;
  nombre: string;
  ingresosTurnos: number;
  ingresosPedidos: number;
  totalRevenue: number;
}

const months = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const RentabilityByBranch = () => {
  const today = new Date();
  const [month, setMonth] = useState<number>(today.getMonth());
  const [year, setYear] = useState<number>(today.getFullYear());

  const [revenueData, setRevenueData] = useState<RevenueEntry[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      try {
        const res = await apiFetch(
          `/sucursales/rentability?month=${month}&year=${year}`,
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const json = await res.json();
        setRevenueData(json?.data ?? json ?? []);
      } catch (error) {
        logger.error(error);
        toast.error("No se pudieron cargar los datos de rentabilidad.");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [month, year]);

  const hasData = revenueData.some(
    (item) =>
      item.ingresosTurnos !== 0 ||
      item.ingresosPedidos !== 0 ||
      item.totalRevenue !== 0,
  );
  const totals = revenueData.reduce(
    (acc, item) => ({
      turnos: acc.turnos + (item.ingresosTurnos || 0),
      pedidos: acc.pedidos + (item.ingresosPedidos || 0),
      total: acc.total + (item.totalRevenue || 0),
    }),
    { turnos: 0, pedidos: 0, total: 0 },
  );

  if (loading)
    return <div className={styles.loadingState}>Cargando datos...</div>;

  return (
    <div className={styles.mainTurnos}>
      <h2 className={styles.pageTitle}>Rentabilidad por Sucursal</h2>

      <div className={localStyles.controlsRow}>
        <div>
          <label className={localStyles.labelBold}>Mes: </label>
          <select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
          >
            {months.map((m, idx) => (
              <option key={m} value={idx}>
                {m}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className={localStyles.labelBold}>Año: </label>
          <input
            className={localStyles.smallInput}
            type="number"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          />
        </div>
      </div>
      <div className={localStyles.tableWrapper}>
        <table className={localStyles.rentTable}>
          <thead>
            <tr>
              <th className={localStyles.thLeft}>Sucursal</th>
              <th className={localStyles.thRight}>Turnos</th>
              <th className={localStyles.thRight}>Pedidos</th>
              <th className={localStyles.thRight}>Total</th>
            </tr>
          </thead>
          <tbody>
            {revenueData.map((item) => (
              <tr key={item.codSucursal}>
                <td className={localStyles.tdCell}>{item.nombre}</td>
                <td className={localStyles.tdRight}>
                  {formatMoney(item.ingresosTurnos)}
                </td>
                <td className={localStyles.tdRight}>
                  {formatMoney(item.ingresosPedidos)}
                </td>
                <td className={localStyles.tdRight}>
                  {formatMoney(item.totalRevenue)}
                </td>
              </tr>
            ))}

            {hasData && (
              <tr>
                <td className={localStyles.tdCell}>
                  <strong>Total general</strong>
                </td>
                <td className={localStyles.tdRight}>
                  <strong>{formatMoney(totals.turnos)}</strong>
                </td>
                <td className={localStyles.tdRight}>
                  <strong>{formatMoney(totals.pedidos)}</strong>
                </td>
                <td className={localStyles.tdRight}>
                  <strong>{formatMoney(totals.total)}</strong>
                </td>
              </tr>
            )}

            {!hasData && (
              <tr>
                <td colSpan={4} className={localStyles.emptyRow}>
                  No se encontraron ingresos para el mes seleccionado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default RentabilityByBranch;
