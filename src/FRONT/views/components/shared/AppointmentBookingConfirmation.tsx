import styles from "./AppointmentBookingConfirmation.module.css";

interface AppointmentBookingConfirmationProps {
  date: string;
  time: string;
  barberName: string;
  branchName: string;
  branchAddress: string;
}

const AppointmentBookingConfirmation = ({
  date,
  time,
  barberName,
  branchName,
  branchAddress,
}: AppointmentBookingConfirmationProps) => (
  <div className={styles.confirmation} role="status">
    <strong className={styles.title}>Turno reservado exitosamente</strong>
    <span>Fecha: {date}</span>
    <span>Hora: {time}</span>
    <span>Barbero: {barberName}</span>
    <span>
      Sucursal: {branchName} — {branchAddress}
    </span>
  </div>
);

export default AppointmentBookingConfirmation;
